import { Composition } from "remotion";
import { Trailer } from "./Trailer";
import timeline from "./timeline.json";

export const Root = () => (
  <Composition id="Trailer" component={Trailer} durationInFrames={timeline.frames} fps={timeline.fps} width={1920} height={1080} />
);
