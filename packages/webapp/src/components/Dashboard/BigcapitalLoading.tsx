import classNames from 'classnames';
import React from 'react';
import { StewardryLogo } from '@/components/Stewardry';

import '@/style/components/BigcapitalLoading.scss';

interface BigcapitalLoadingProps {
  className?: string;
}

/**
 * The loading screen. Keeps its historical class names so the existing
 * spinner/backdrop styling keeps applying; only the logo inside changed.
 */
export default function BigcapitalLoading({
  className,
}: BigcapitalLoadingProps) {
  return (
    <div className={classNames('bigcapital-loading', className)}>
      <div className="center">
        <StewardryLogo size={44} />
      </div>
    </div>
  );
}
