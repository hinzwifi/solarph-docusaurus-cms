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
      <Footer {...props} />
      <CmsComments postSlug={postSlug} />
    </>
  );
}
