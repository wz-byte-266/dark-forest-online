export const NSFW_WALLPAPERS = [
  {
    id: 'theme_nsfw_xi_zao',
    name: '一起洗澡',
    landscape: 'https://i.postimg.cc/sDGxYtgV/xi-zao3-clean.png',
    portrait: 'https://i.postimg.cc/K8vZ9wZt/xi-zao4-clean.png',
  },
  {
    id: 'theme_nsfw_hao_hao_xue_xi',
    name: '好好学习',
    landscape: 'https://i.postimg.cc/RV8RG6xV/hao-hao-xue-xi2-clean.png',
    portrait: 'https://i.postimg.cc/FKXx5MK8/hao-hao-xue-xi-clean.png',
  },
  {
    id: 'theme_nsfw_xun_gou',
    name: '训狗play',
    landscape: 'https://i.postimg.cc/76G75Xbh/xun-gou4-clean.png',
    portrait: 'https://i.postimg.cc/qRhnNQg8/xun-gou2-clean.png',
  },
  {
    id: 'theme_nsfw_qqny_f',
    name: '【女性向】情趣内衣',
    landscape: 'https://i.postimg.cc/RCXp7Db2/qqny4-clean.png',
    portrait: 'https://i.postimg.cc/T3WkXYYr/qqny-clean.png',
  },
  {
    id: 'theme_nsfw_qqny_m',
    name: '【男性向】情趣内衣',
    landscape: 'https://i.postimg.cc/SRk0nYj0/qqny3-clean.png',
    portrait: 'https://i.postimg.cc/tRNQLkvS/qqny2-clean.png',
  },
  {
    id: 'theme_nsfw_zhi_bo_jian_f',
    name: '【女性向】直播间',
    landscape: 'https://i.postimg.cc/BZT1LjM8/zhi-bo-jian6-clean.png',
    portrait: 'https://i.postimg.cc/85WfbcGZ/zhi-bo-jian7-clean.png',
  },
  {
    id: 'theme_nsfw_zhi_bo_jian_m',
    name: '【男性向】直播间',
    landscape: 'https://i.postimg.cc/SQ6z2nDn/zhi-bo-jian4-clean.png',
    portrait: 'https://i.postimg.cc/y6mSgDvk/zhi-bo-jian3-clean.png',
  },
  {
    id: 'theme_nsfw_xiao_e_mo',
    name: '【男性向】小恶魔',
    landscape: 'https://i.postimg.cc/DfGymRfg/xiao-e-mo-clean.png',
    portrait: 'https://i.postimg.cc/rs58bRYq/xiao-e-mo2-clean.png',
  },
  {
    id: 'theme_nsfw_bei_pu_dao',
    name: '【女性向】被扑倒',
    landscape: 'https://i.postimg.cc/7LcwZnFb/bei-pu-dao2-clean.png',
    portrait: 'https://i.postimg.cc/4d9Z7hGt/bei-pu-dao-clean.png',
  },
  {
    id: 'theme_nsfw_sheng_dan_li_wu',
    name: '【男性向】圣诞礼物',
    landscape: 'https://i.postimg.cc/hG7PxYb8/sheng-dan-li-wu2-clean.png',
    portrait: 'https://i.postimg.cc/63rWbGmk/sheng-dan-li-wu-clean.png',
  },
  {
    id: 'theme_nsfw_dui_jing',
    name: '【男性向】对镜',
    landscape: 'https://i.postimg.cc/9X45f9bR/dui-jing-clean.png',
    portrait: 'https://i.postimg.cc/dDM9spBL/dui-jing3-clean.png',
  },
  {
    id: 'theme_nsfw_yu_shi',
    name: '【男性向】浴室',
    landscape: 'https://i.postimg.cc/Gh2BtqNc/yu-shi3-clean.png',
    portrait: 'https://i.postimg.cc/HsxJnBK8/yu-shi-clean.png',
  },
  {
    id: 'theme_nsfw_bai_wa',
    name: '【男性向】白袜（需vpn）',
    landscape: 'https://images4.imgbox.com/0d/49/WbZUyM3I_o.png',
    portrait: 'https://images4.imgbox.com/a8/c8/EH54GDGI_o.png',
  },
  {
    id: 'theme_nsfw_shi_hou',
    name: '【男性向】事后',
    landscape: 'https://i.postimg.cc/J72LMxWm/shi-hou5-clean.png',
    portrait: 'https://i.postimg.cc/Dy4KZG2p/shi-hou6-clean.png',
  },
  {
    id: 'theme_nsfw_cai_cai_ni',
    name: '【女性向】踩踩你',
    landscape: 'https://i.postimg.cc/13R42M0m/cai-cai-ni4-clean.png',
    portrait: 'https://i.postimg.cc/529jTpBZ/cai-cai-ni6-clean.png',
  },
  {
    id: 'theme_nsfw_bi_chi_bang',
    name: '【女性向】必吃榜榜首',
    landscape: 'https://i.postimg.cc/mgWy9xGX/bi-chi-bang2-clean.png',
    portrait: 'https://i.postimg.cc/d0qRW835/bi-chi-bang-clean.png',
  },
];

export const NSFW_WALLPAPER_BY_ID = new Map(NSFW_WALLPAPERS.map((item) => [item.id, item]));

export function nsfwWallpaperFilename(wallpaper, orientation) {
  const source = new URL(wallpaper[orientation]);
  const sourceKey = source.pathname.split('/').filter(Boolean).join('-');
  return `${wallpaper.id}-${orientation}-${sourceKey}`;
}
