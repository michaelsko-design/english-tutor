import React from 'react';
import { useArtStatus } from '../../hooks/useArtStatus';

interface StoryArtProps {
  /** The picture of the story on screen (`getStepStoryArt`) */
  src: string;
}

/**
 * The story step's spot illustration (Feature 25). Shows nothing until the file exists. The
 * mission runner preloads it at the start, so it is known by now.
 */
export const StoryArt: React.FC<StoryArtProps> = ({ src }) => {
  const status = useArtStatus(src);
  if (status !== 'loaded') return null;

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="w-full max-h-[28svh] sm:max-h-60 object-cover rounded-2xl shadow-md select-none sm:short:hidden"
    />
  );
};
