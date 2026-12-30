import type { CSSProperties, ImgHTMLAttributes } from 'react';
import s from './Certificate.module.css';

// Measure the printed frame on each original. Only scanner margins are outside
// these windows. Business and production both have text below the frame.
const scans: Record<string, {
  width: number; height: number; left: number; top: number; right: number; bottom: number;
}> = {
  artwork:    {width:3507, height:2481, left:222, top:2,  right:1,  bottom:42},
  production: {width:1810, height:1280, left:12,  top:14, right:33, bottom:28},
  business:   {width:1280, height:1761, left:10,  top:31, right:53, bottom:20},
};

export function scanWindow(src: string) {
  return scans[src.split('/').pop()!.split('.')[0]];
}

export function scanRatio(src: string) {
  const scan = scanWindow(src);
  return scan && (scan.width - scan.left - scan.right) / (scan.height - scan.top - scan.bottom);
}

type Props = Pick<ImgHTMLAttributes<HTMLImageElement>, 'loading' | 'onError' | 'onLoad'> & {
  src: string; alt: string; preview?: string;
};

export default function Certificate({src, alt, preview, ...props}: Props) {
  const name = src.split('/').pop()!.split('.')[0];
  const scan = scans[name];
  if (!scan) return <img src={src} alt={alt} draggable={false} {...props}/>;
  const w = scan.width - scan.left - scan.right;
  const h = scan.height - scan.top - scan.bottom;
  const style = {
    '--ratio': w / h,
    '--scan-width': 100 * scan.width / w + '%',
    '--scan-x': -100 * scan.left / w + '%',
    '--scan-y': -100 * scan.top / h + '%',
  } as CSSProperties;
  return <span className={s.fit} data-certificate={name} style={style}>
    <picture className={s.paper} data-paper="">
      {src.endsWith('.webp') && <source type="image/avif"
        srcSet={'/media/'+name+'-sm.avif 820w, /media/'+name+'.avif ' + (name === 'business' ? 887 : 1320) + 'w'}
        sizes="(max-width: 780px) 92vw, (max-width: 1100px) 52vw, 610px" />}
      <img src={src} alt={alt} draggable={false} width={scan.width} height={scan.height}
        style={preview ? {backgroundImage: 'url("' + preview + '")', backgroundSize: '100% 100%'} : undefined}
        {...props} />
    </picture>
  </span>;
}
