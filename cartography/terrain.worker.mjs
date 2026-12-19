import { drawing } from "./drawing.mjs";
drawing(() => self.postMessage({ refresh: true }))
  .then(({ render }) => {
    self.onmessage = ({ data }) => {
      const frame = render(data);
      self.postMessage(frame, [frame.bitmap]);
    };
    self.postMessage({ ready: true });
  })
  .catch(() => self.postMessage({ failed: true }));
