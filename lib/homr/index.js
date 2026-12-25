/**
 * homr-web: homr's optical music recognition in the browser. One page image
 * in, MusicXML and the staff rectangles out, in the shape the AbcMusicStudio
 * server's homr route answers. Everything runs in a module Worker.
 */
export { createRecognizer } from "./client.js";
export { columnInPage, staffInPage } from "./pipeline/page-crop.js";
export { BACKENDS, PROGRESS_STAGES, RECOGNIZE_ERRORS } from "./result.js";
export { pitchTab, standardTuning, tuningOf } from "./tab/pitch.js";
export { TAB_SLUR_KINDS, TAB_TECHNIQUES } from "./tab/read.js";
export { NOTE_VALUES, needsOf, resolveTab, TAB_INSTRUMENTS, tabPrerequisites, ticksOf, } from "./tab/tune.js";
export { midiOfPitch, TAB_INSTRUMENT_KINDS, tuningCandidates, } from "./tab/tuning.js";
export { HOMR_COMMIT, HOMR_VERSION } from "./version.js";
