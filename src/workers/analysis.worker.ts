import { analyze, type AnalysisJob } from "../engine/analysis";
self.onmessage = ({ data }: MessageEvent<AnalysisJob>) => {
  try {
    self.postMessage({ rows: analyze(data) });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : "Could not calculate seat metrics.",
    });
  }
};
