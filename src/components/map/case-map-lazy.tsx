'use client';

import dynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type CaseMapType from '@/components/map/case-map';

const CaseMap = dynamic(() => import('@/components/map/case-map'), {
  ssr: false,
  loading: () => <div className="h-[320px] w-full animate-pulse rounded-2xl bg-[#dce8e1]" />,
});

/** Pembungkus peta yang hanya dimuat di browser (Leaflet butuh `window`). */
export function CaseMapLazy(props: ComponentProps<typeof CaseMapType>) {
  return <CaseMap {...props} />;
}
