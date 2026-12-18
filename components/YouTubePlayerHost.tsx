"use client";

import React from "react";

// Audio-only playback is handled exclusively by PlayerContext (<audio id="chill-global-audio">)
// and PlayerBar. No YouTube IFrame or video player is rendered.
export const YouTubePlayerHost: React.FC = () => {
  return null;
};

export default YouTubePlayerHost;
