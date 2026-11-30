// @ts-nocheck
import React from 'react';
import { Link } from 'react-router-dom';
import { For } from '@/components';

import '@/style/pages/FinancialStatements/FinancialSheets.scss';
import { useFilterShortcutBoxesSection } from './components';

function ShortcutBox({ title, link, description }) {
  return (
    <Link className="financial-reports__item homepage-shortcut" to={link}>
      <h3 className="title">{title}</h3>
      <p className="desc">{description}</p>
    </Link>
  );
}

function ShortcutBoxes({ sectionTitle, shortcuts }) {
  return (
    <div className="financial-reports__section">
      <h2 className="section-title">{sectionTitle}</h2>
      <div className="financial-reports__list">
        <For render={ShortcutBox} of={shortcuts} />
      </div>
    </div>
  );
}

export function ShortcutBoxesSection({ section }) {
  const BoxSection = useFilterShortcutBoxesSection(section);
  return <For render={ShortcutBoxes} of={BoxSection} />;
}
