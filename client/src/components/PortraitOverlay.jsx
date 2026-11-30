import { useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';

export default function PortraitOverlay() {
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth;
      const smallWidth = window.innerWidth < 900;
      setIsPortraitMobile(portrait && smallWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortraitMobile) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md p-6 text-center">
      <div className="mb-4 rounded-2xl border border-cyan-500/40 bg-cyan-950/40 p-5 shadow-lg shadow-cyan-500/10">
        <RotateCw className="h-12 w-12 text-cyan-400 animate-spin" style={{ animationDuration: '3s' }} />
      </div>
      <h2 className="text-xl font-bold text-slate-100 mb-2">请旋转手机至横屏游玩</h2>
      <p className="text-sm text-slate-400 max-w-xs">
        《代号：黑暗森林》采用横屏桌面星图布局，横屏可获得最佳操作视野。
      </p>
    </div>
  );
}
