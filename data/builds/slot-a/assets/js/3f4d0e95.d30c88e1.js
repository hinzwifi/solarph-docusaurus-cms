"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[6491],{

/***/ 7830
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_01_start_here_listing_down_consumption_mdx_3f4_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-01-start-here-listing-down-consumption-mdx-3f4.json
const site_docs_01_start_here_listing_down_consumption_mdx_3f4_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"start-here/listing-down-consumption","title":"Listing down Consumption","description":"This is where you look at appliances\' consumption to better gauge for your system.","source":"@site/docs/01-start-here/listing-down-consumption.mdx","sourceDirName":"01-start-here","slug":"/start-here/listing-down-consumption","permalink":"/docs/start-here/listing-down-consumption","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":1,"frontMatter":{"sidebar_position":1,"description":"This is where you look at appliances\' consumption to better gauge for your system.","title":"Listing down Consumption","comments_enabled":true},"sidebar":"tutorialSidebar","previous":{"title":"Sizing Your Solar System","permalink":"/docs/start-here/sizing-your-system"},"next":{"title":"Grid-Tie vs. Hybrid vs. Off-Grid","permalink":"/docs/start-here/grid-tie-vs-hybrid-vs-off-grid"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
;// ./docs/01-start-here/listing-down-consumption.mdx


const frontMatter = {
	sidebar_position: 1,
	description: 'This is where you look at appliances\' consumption to better gauge for your system.',
	title: 'Listing down Consumption',
	comments_enabled: true
};
const contentTitle = 'Where to start?';

const assets = {

};



const toc = [];
function _createMdxContent(props) {
  const _components = {
    h1: "h1",
    header: "header",
    li: "li",
    ol: "ol",
    ...(0,lib/* useMDXComponents */.R)(),
    ...props.components
  }, {LiveCounter, LiveCounterGrid, LiveTicker} = _components;
  if (!LiveCounter) _missingMdxReference("LiveCounter", true);
  if (!LiveCounterGrid) _missingMdxReference("LiveCounterGrid", true);
  if (!LiveTicker) _missingMdxReference("LiveTicker", true);
  return (0,jsx_runtime.jsxs)(jsx_runtime.Fragment, {
    children: [(0,jsx_runtime.jsx)(_components.header, {
      children: (0,jsx_runtime.jsx)(_components.h1, {
        id: "where-to-start",
        children: "Where to start?"
      })
    }), "\n", (0,jsx_runtime.jsxs)(_components.ol, {
      children: ["\n", (0,jsx_runtime.jsx)(_components.li, {
        children: "Check your appliances' wattage it is ones with the letter W on it and write them down on a list."
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(LiveCounterGrid, {
      group: "ph-grid-rates"
    }), "\n", (0,jsx_runtime.jsx)(LiveTicker, {
      group: "ph-grid-rates"
    }), "\n", (0,jsx_runtime.jsx)(LiveCounter, {
      id: "iligan-light",
      compact: true
    }), "\n", (0,jsx_runtime.jsx)(LiveCounter, {
      id: "iligan-light",
      showHistory: true
    })]
  });
}
function MDXContent(props = {}) {
  const {wrapper: MDXLayout} = {
    ...(0,lib/* useMDXComponents */.R)(),
    ...props.components
  };
  return MDXLayout ? (0,jsx_runtime.jsx)(MDXLayout, {
    ...props,
    children: (0,jsx_runtime.jsx)(_createMdxContent, {
      ...props
    })
  }) : _createMdxContent(props);
}
function _missingMdxReference(id, component) {
  throw new Error("Expected " + (component ? "component" : "object") + " `" + id + "` to be defined: you likely forgot to import, pass, or provide it.");
}



/***/ }

}]);