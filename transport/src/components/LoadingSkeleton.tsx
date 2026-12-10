import React from 'react';

export function LoadingSkeleton() {
  return (
    <div className="min-h-screen w-full bg-canvas px-page-margin lg:px-0 py-gutter-xl flex flex-col gap-gutter-lg animate-pulse">
      <div className="flex items-center justify-between pb-gutter-md border-b border-line">
        <div className="h-7 w-48 rounded-md bg-surface-elevated" />
        <div className="flex items-center gap-gutter-sm">
          <div className="h-10 w-10 rounded-full bg-surface-elevated" />
          <div className="h-10 w-28 rounded-full bg-surface-elevated hidden lg:block" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-5 h-56 rounded-xl bg-surface-card border border-line card-elevated" />
        <div className="lg:col-span-7 h-56 rounded-xl bg-surface-card border border-line card-elevated" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
        <div className="h-40 rounded-lg bg-surface-card border border-line card-elevated" />
        <div className="h-40 rounded-lg bg-surface-card border border-line card-elevated" />
        <div className="h-40 rounded-lg bg-surface-card border border-line card-elevated" />
      </div>
    </div>
  );
}
