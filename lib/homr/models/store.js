/**
 * The catalogue of artifacts over one realm's runtime: it resolves a role to a
 * plan, gets that plan's bytes past two boundaries, and reports what it did.
 * Everything it touches outside the library is injected, so this module
 * contains no environment test and no I/O of its own.
 *
 * The one guarantee worth stating twice: bytes are verified against the
 * manifest's digest on *every* load, cache hits included, and nothing
 * unverified is ever written to the cache. So the cache holds complete verified
 * artifacts or nothing, an interrupted download leaves no trace, and a poisoned
 * entry heals itself once.
 */
import { placementOf } from "./backend.js";
import { asBufferSource } from "./cache.js";
import { ModelError } from "./errors.js";
import { DEFAULT_CATALOG, resolveRole } from "./manifest.js";
import { openModelSession } from "./session.js";
/**
 * `globalThis.fetch`, streamed so progress is reported. One implementation for
 * Node 22+ and the browser: fetch is a global, not an environment branch.
 *
 * This is the boundary the network sits behind, so it is also where a bad
 * response becomes a ModelError. Errors from an injected fetch are left alone:
 * that port is its own boundary.
 */
export function httpFetch() {
    return async ({ onProgress, signal, url }) => {
        const response = await globalThis.fetch(url, signal === undefined ? {} : { signal });
        if (!response.ok) {
            const status = `${response.status} ${response.statusText}`.trim();
            throw new ModelError("fetch-failed", `${url} answered ${status}`, {
                actual: status,
                id: url,
            });
        }
        const { body } = response;
        if (body === null || onProgress === undefined) {
            return new Uint8Array(await response.arrayBuffer());
        }
        const total = Number(response.headers.get("content-length") ?? 0);
        let received = 0;
        // Counted through a transform rather than a read loop, so the whole body is
        // still assembled by the platform.
        const counted = body.pipeThrough(new TransformStream({
            transform: (chunk, controller) => {
                received += chunk.length;
                onProgress(received, total);
                controller.enqueue(chunk);
            },
        }));
        return new Uint8Array(await new Response(counted).arrayBuffer());
    };
}
/**
 * Lower-case hex, which is the form tools/gen-manifest.mjs writes into
 * ARTIFACTS. That generator hashes with node:crypto and cannot import a .ts
 * file, so the two implementations are held together by a test over a real
 * artifact rather than by a shared import.
 */
export async function sha256Hex(bytes) {
    const digest = await crypto.subtle.digest("SHA-256", asBufferSource(bytes));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
/**
 * Length before digest, so a 404 HTML page served in place of a model is
 * refused by a message naming the length rather than by two unreadable digests.
 */
async function digestAgainst(artifact, bytes) {
    if (bytes.length !== artifact.bytes) {
        return {
            actual: `${bytes.length} bytes`,
            expected: `${artifact.bytes} bytes`,
            kind: "wrong",
            why: `holds ${bytes.length} bytes, the manifest says ${artifact.bytes} bytes`,
        };
    }
    const started = performance.now();
    const actual = await sha256Hex(bytes);
    const ms = performance.now() - started;
    if (actual !== artifact.sha256) {
        return {
            actual,
            expected: artifact.sha256,
            kind: "wrong",
            why: `hashes to ${actual}, the manifest says ${artifact.sha256}`,
        };
    }
    return { kind: "ok", ms };
}
/** A cache write or drop that fails (quota, private mode, a revoked handle) must not fail the load. */
async function bestEffort(work) {
    await work.catch(() => undefined);
}
/** Tolerates a baseUrl with no trailing slash rather than silently fetching `/modelsHASH/…`. */
const urlOf = (baseUrl, urlPath) => baseUrl.endsWith("/") ? `${baseUrl}${urlPath}` : `${baseUrl}/${urlPath}`;
/** A class, not a factory: it owns mutable state and lives in a Worker, per the project's Worker-state convention. */
export class ModelStore {
    placement;
    runtime;
    #baseUrl;
    /** In-flight loads only, keyed on sha256. See #loadBytes for why an entry never outlives its load. */
    #bytes = new Map();
    #cache;
    #catalog;
    /**
     * Whether this store is closed, and the abort that makes it so: one piece of
     * state rather than a flag beside a controller, so a load cannot read the two
     * disagreeing. Aborting also releases a 57 MB download's socket instead of
     * leaving it to finish into nothing.
     */
    #closing = new AbortController();
    #fetchBytes;
    #onEvent;
    /** Open sessions, keyed on role and batch. Nothing else can vary: the provider, the output locations and the graph options are policy derived from (role, placement), so there is no option bag to hash. */
    #sessions = new Map();
    constructor(options) {
        const placement = options.placement ?? placementOf(options.runtime);
        // The dangerous half of the placement axis: the fp16 artifacts run happily
        // on the wasm execution provider, so artifactsFor is left free, but the
        // webgpu provider on a runtime that never configured a GPU device cannot
        // produce a session at all.
        if (placement.provider === "webgpu" &&
            options.runtime.backend !== "webgpu") {
            throw new ModelError("bad-placement", `placement asks for the webgpu execution provider on a ${options.runtime.backend} runtime`, { actual: options.runtime.backend, expected: "webgpu" });
        }
        this.#baseUrl = options.baseUrl;
        this.#cache = options.cache;
        this.#catalog = options.catalog ?? DEFAULT_CATALOG;
        this.#fetchBytes = options.fetchBytes ?? httpFetch();
        this.#onEvent = options.onEvent;
        this.placement = placement;
        this.runtime = options.runtime;
    }
    /** What this role would use, without fetching anything. The app asks before deciding whether to pull 160 MB over a phone connection. */
    plan(role) {
        return resolveRole(this.#catalog, role, this.placement);
    }
    /** Verified bytes in the cache for these roles, and no sessions. The transcriber page calls this while the musician is still choosing a file. Cheap and safe to call twice. */
    async prefetch(roles, signal) {
        await Promise.all(roles.map((role) => this.#loadBytes(this.plan(role), signal)));
    }
    /**
     * The session for this role. Opening the same role with the same tuning
     * returns the same session, and the store owns it until close().
     *
     * The verified bytes are a local of #openSession and nothing outlives it, so
     * ort has copied them into wasm memory by the time the last reference goes:
     * 57 MB held for nothing is a real cost on iOS, where a tab dies near 1 GB.
     */
    async open(role, tuning = {}) {
        const key = `${role}@${tuning.batch ?? 0}`;
        const inFlight = this.#sessions.get(key);
        if (inFlight !== undefined) {
            return await inFlight;
        }
        const plan = this.plan(role);
        this.#assertOpen(plan.artifactId);
        const opening = this.#openSession(plan, tuning);
        this.#sessions.set(key, opening);
        return await opening.catch((cause) => {
            if (this.#sessions.get(key) === opening) {
                this.#sessions.delete(key);
            }
            throw cause;
        });
    }
    /** Idempotent, and safe during a load or an open, which then reject with store-closed. */
    async close() {
        this.#bytes.clear();
        this.#closing.abort();
        const opened = [...this.#sessions.values()];
        this.#sessions.clear();
        // A session that never opened has nothing to release, and its rejection is
        // already the caller's.
        await Promise.all(opened.map((pending) => pending.then((session) => session.close(), () => undefined)));
    }
    async #openSession(plan, tuning) {
        const bytes = await this.#loadBytes(plan, undefined);
        this.#assertOpen(plan.artifactId);
        const started = performance.now();
        const session = await openModelSession(plan, bytes, tuning);
        this.#emit({
            artifact: plan.artifactId,
            kind: "opened",
            ms: performance.now() - started,
            provider: plan.provider,
            role: plan.role,
        });
        return session;
    }
    /**
     * Single flight on the artifact's digest, so two concurrent loads of segnet
     * in one realm share one 57 MB download. Across realms (phase 3's Worker and
     * phase 7's are separate realms and cannot share a Map) the content-keyed
     * cache makes the duplicate harmless: two writers put identical bytes under
     * one key.
     *
     * The entry is dropped as soon as the load settles, in either direction. It
     * deliberately does not outlive the load: holding a fulfilled 57 MB
     * Uint8Array for a caller who may never come is the cost this phase refuses
     * on a tab that dies near 1 GB, which is the same reason a session drops its
     * bytes the moment ort has copied them. A later caller reads the verified
     * entry back out of the cache and re-digests it, measured at 33 ms for
     * segnet.
     */
    async #loadBytes(plan, signal) {
        const { sha256 } = plan.artifact;
        const inFlight = this.#bytes.get(sha256);
        if (inFlight !== undefined) {
            return await inFlight;
        }
        this.#assertOpen(plan.artifactId);
        const load = this.#verifiedBytes(plan, signal);
        this.#bytes.set(sha256, load);
        return await load.finally(() => {
            if (this.#bytes.get(sha256) === load) {
                this.#bytes.delete(sha256);
            }
        });
    }
    async #verifiedBytes(plan, signal) {
        const { artifact, artifactId } = plan;
        const cached = await this.#readCache(artifact.sha256);
        if (cached !== undefined) {
            const digest = await digestAgainst(artifact, cached);
            this.#assertOpen(artifactId);
            if (digest.kind === "ok") {
                this.#emit({
                    artifact: artifactId,
                    bytes: cached.length,
                    from: this.#cache.kind,
                    kind: "cached",
                });
                this.#emit({ artifact: artifactId, kind: "verified", ms: digest.ms });
                return cached;
            }
            // Dropped and re-fetched once. The network's answer is then final: there
            // is no loop and no third attempt.
            this.#emit({
                actual: digest.actual,
                artifact: artifactId,
                expected: digest.expected,
                kind: "rejected",
                source: "cache",
            });
            await bestEffort(this.#cache.drop(artifact.sha256));
        }
        this.#assertOpen(artifactId);
        const fetched = await this.#download(plan, signal);
        this.#assertOpen(artifactId);
        const digest = await digestAgainst(artifact, fetched);
        if (digest.kind === "wrong") {
            this.#emit({
                actual: digest.actual,
                artifact: artifactId,
                expected: digest.expected,
                kind: "rejected",
                source: "network",
            });
            throw new ModelError("digest-mismatch", `${artifactId} from the network ${digest.why}`, { actual: digest.actual, expected: digest.expected, id: artifactId });
        }
        this.#emit({ artifact: artifactId, kind: "verified", ms: digest.ms });
        await bestEffort(this.#cache.write(artifact.sha256, fetched));
        return fetched;
    }
    /** Any throw is a miss, so an unreadable cache costs a download rather than a load. */
    async #readCache(sha256) {
        return await this.#cache.read(sha256).catch(() => undefined);
    }
    async #download(plan, signal) {
        const { artifact, artifactId } = plan;
        const url = urlOf(this.#baseUrl, artifact.urlPath);
        const signals = signal === undefined
            ? [this.#closing.signal]
            : [signal, this.#closing.signal];
        try {
            return await this.#fetchBytes({
                onProgress: this.#onEvent === undefined
                    ? undefined
                    : (received, total) => {
                        this.#emit({
                            artifact: artifactId,
                            kind: "download",
                            received,
                            total,
                        });
                    },
                signal: AbortSignal.any(signals),
                url,
            });
        }
        catch (cause) {
            // A close() during the download is the reason it failed, and a caller
            // acts on that rather than on an AbortError from a socket.
            this.#assertOpen(artifactId);
            throw cause;
        }
    }
    #assertOpen(artifactId) {
        if (this.#closing.signal.aborted) {
            throw new ModelError("store-closed", `the store was closed while loading ${artifactId}`, { id: artifactId });
        }
    }
    #emit(event) {
        this.#onEvent?.(event);
    }
}
