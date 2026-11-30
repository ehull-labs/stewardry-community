import intl from 'react-intl-universal';

export const getFooterLinks = (): Array<{ title: string; link: string }> => [
  {
    title: intl.get('footer.guides'),
    link: 'https://stewardry.co.uk/guides/',
  },
  {
    title: intl.get('support'),
    link: 'https://stewardry.co.uk/about/#get-in-touch',
  },
  {
    title: intl.get('footer.open_source'),
    link: 'https://stewardry.co.uk/open-source',
  },
  {
    title: 'Stewardry',
    link: 'https://stewardry.co.uk',
  },
];
