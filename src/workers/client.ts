import type { Job, Reply } from "./optimize.worker";

// Call from the browser. Terminate the job when inputs change or the view unmounts.
export function runOptimization(job: Job, onReply: (reply: Reply) => void) {
  const worker = new Worker(new URL("./optimize.worker.ts", import.meta.url), { type: "module" });
  const cancel = () => worker.terminate();
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.type !== "progress") cancel();
    onReply(data);
  };
  worker.onerror = (event) => {
    cancel();
    onReply({ id: job.id, type: "error", message: event.message });
  };
  worker.postMessage(job);
  return cancel;
}
