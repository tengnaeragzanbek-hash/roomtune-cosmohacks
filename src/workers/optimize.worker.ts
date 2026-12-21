import { optimize, type Request, type Progress } from "../engine/optimizer";

import { preview } from "../engine/preview";
export type Job = { id: string; input: Request; previewOnly?: boolean };
export type Reply = { id: string } & (
  | { type: "progress"; progress: Progress }
  | { type: "preview"; result: ReturnType<typeof preview> }
  | { type: "result"; result: ReturnType<typeof optimize> }
  | { type: "error"; message: string }
);

self.onmessage = ({ data: { id, input, previewOnly } }: MessageEvent<Job>) => {
  const send = (reply: Reply) => self.postMessage(reply);
  try {
    if (previewOnly) return send({ id, type: "preview", result: preview(input) });
    const result = optimize(input, (progress) => send({ id, type: "progress", progress }));
    send({ id, type: "result", result });
  } catch (error) {
    send({ id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
