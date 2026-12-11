import { nsfwWallpaperFilename } from '../data/nsfwWallpapers';

export default function NsfwWallpaper({ wallpaper, blurred, className = '' }) {
  const landscape = `/api/wallpapers/nsfw/${nsfwWallpaperFilename(wallpaper, 'landscape')}`;
  const portrait = `/api/wallpapers/nsfw/${nsfwWallpaperFilename(wallpaper, 'portrait')}`;
  return (
    <picture className={`df-nsfw-wallpaper ${className}`} data-blurred={blurred} aria-hidden="true">
      <source media="(orientation: portrait)" srcSet={portrait} />
      <img src={landscape} alt="" />
    </picture>
  );
}
