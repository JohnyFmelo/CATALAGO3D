const LOGO_SRC = '/assets/aistudio/Criar_logo_Studio_3D_e6ebec4e_2K_075a07e2.jpg';

interface BrandLogoProps {
  variant?: 'full' | 'compact';
  className?: string;
}

export function BrandLogo({ variant = 'full', className = '' }: BrandLogoProps) {
  if (variant === 'compact') {
    return (
      <div
        className={`relative w-10 h-10 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden shrink-0 ${className}`}
      >
        <img
          src={LOGO_SRC}
          alt="Criar Studio 3D"
          className="absolute max-w-none w-auto h-[250%] top-1/2 left-1/2 [transform:translate(-50%,-32.5%)] brightness-[1.04] contrast-[1.08] mix-blend-multiply dark:invert dark:brightness-100 dark:contrast-[1.1] dark:mix-blend-screen"
        />
      </div>
    );
  }

  return (
    <div className={`w-full flex flex-col items-center ${className}`}>
      <div className="relative w-full max-w-[160px] aspect-[4/3] overflow-hidden">
        <img
          src={LOGO_SRC}
          alt="Criar Studio 3D"
          className="absolute max-w-none w-auto h-[136%] top-1/2 left-1/2 [transform:translate(-50%,-50%)] brightness-[1.04] contrast-[1.08] mix-blend-multiply dark:invert dark:brightness-100 dark:contrast-[1.1] dark:mix-blend-screen"
        />
      </div>
    </div>
  );
}
