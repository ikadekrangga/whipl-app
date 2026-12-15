// The worker only runs for long traces, so it may hold every plugin.
import { runPlugin } from '@whipl/visualizer-engine';

export interface TraceRequest {
  type: string;
  config: unknown;
}

// Runs one built-in plugin off the main thread and posts its Trace.
self.onmessage = ({ data }: MessageEvent<TraceRequest>) => {
  self.postMessage(runPlugin(data.type, data.config));
};
