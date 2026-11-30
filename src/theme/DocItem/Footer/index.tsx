import React from 'react';
import Footer from '@theme-original/DocItem/Footer';
import type FooterType from '@theme/DocItem/Footer';
import type {WrapperProps} from '@docusaurus/types';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import CmsComments from '@site/src/components/CmsComments';

type Props = WrapperProps<typeof FooterType>;

export default function FooterWrapper(props: Props): React.ReactElement {
  const {metadata} = useDoc();
  const postSlug = metadata.source
    .replace(/^@site\/docs\//, '')
    .replace(/\.(md|mdx)$/i, '')
    .toLowerCase();

  return (
    <>
      <div className="no-print" style={{marginTop: '1.5rem', marginBottom: '0.75rem', display: 'flex', justifyContent: 'flex-end'}}>
        <button
          type="button"
          className="button button--secondary button--sm"
          onClick={() => window.print()}
          title="Print or Save this guide as a clean PDF"
        >
          Print / Save as PDF
        </button>
      </div>
      <Footer {...props} />
      <div className="no-print">
        <CmsComments postSlug={postSlug} />
      </div>
    </>
  );
}
