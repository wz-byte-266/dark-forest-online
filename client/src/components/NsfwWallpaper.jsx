export default function NsfwWallpaper({ wallpaper, blurred, className = '' }) {
  return (
    <picture className={`df-nsfw-wallpaper ${className}`} data-blurred={blurred} aria-hidden="true">
      <source media="(orientation: portrait)" srcSet={wallpaper.portrait} />
      <img src={wallpaper.landscape} alt="" referrerPolicy="no-referrer" />
    </picture>
  );
}
