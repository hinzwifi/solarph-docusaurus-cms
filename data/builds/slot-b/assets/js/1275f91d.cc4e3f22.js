"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[3546],{

/***/ 9020
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_04_net_metering_and_permits_02_zero_export_vs_bi_directional_md_127_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-04-net-metering-and-permits-02-zero-export-vs-bi-directional-md-127.json
const site_docs_04_net_metering_and_permits_02_zero_export_vs_bi_directional_md_127_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"net-metering-and-permits/zero-export-vs-bi-directional","title":"Zero-Export vs. Bi-Directional Meters (\\"Guerilla Solar\\" Rules)","description":"If you have a solar system without an approved Net Metering agreement, how your inverter handles excess power matters—both for your electric bill and utility compliance.","source":"@site/docs/04-net-metering-and-permits/02-zero-export-vs-bi-directional.md","sourceDirName":"04-net-metering-and-permits","slug":"/net-metering-and-permits/zero-export-vs-bi-directional","permalink":"/docs/net-metering-and-permits/zero-export-vs-bi-directional","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":2,"frontMatter":{"sidebar_position":2},"sidebar":"tutorialSidebar","previous":{"title":"Meralco & Electric Coop Net Metering Guide","permalink":"/docs/net-metering-and-permits/meralco-and-ec-net-metering"},"next":{"title":"Troubleshooting & FAQs","permalink":"/docs/category/troubleshooting--faqs"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
;// ./docs/04-net-metering-and-permits/02-zero-export-vs-bi-directional.md


const frontMatter = {
	sidebar_position: 2
};
const contentTitle = 'Zero-Export vs. Bi-Directional Meters ("Guerilla Solar" Rules)';

const assets = {

};



const toc = [{
  "value": "TL;DR: Zero-Export vs. Bi-Directional",
  "id": "tldr-zero-export-vs-bi-directional",
  "level": 2
}, {
  "value": "Why Exporting Without a Bi-Directional Meter Backfires",
  "id": "why-exporting-without-a-bi-directional-meter-backfires",
  "level": 2
}, {
  "value": "Understanding &quot;Guerilla Solar&quot; &amp; Utility Inspections",
  "id": "understanding-guerilla-solar--utility-inspections",
  "level": 2
}, {
  "value": "Common Beginner Mistakes to Avoid",
  "id": "common-beginner-mistakes-to-avoid",
  "level": 2
}];
function _createMdxContent(props) {
  const _components = {
    em: "em",
    h1: "h1",
    h2: "h2",
    header: "header",
    li: "li",
    ol: "ol",
    p: "p",
    strong: "strong",
    table: "table",
    tbody: "tbody",
    td: "td",
    th: "th",
    thead: "thead",
    tr: "tr",
    ul: "ul",
    ...(0,lib/* useMDXComponents */.R)(),
    ...props.components
  };
  return (0,jsx_runtime.jsxs)(jsx_runtime.Fragment, {
    children: [(0,jsx_runtime.jsx)(_components.header, {
      children: (0,jsx_runtime.jsx)(_components.h1, {
        id: "zero-export-vs-bi-directional-meters-guerilla-solar-rules",
        children: "Zero-Export vs. Bi-Directional Meters (\"Guerilla Solar\" Rules)"
      })
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["If you have a solar system without an approved Net Metering agreement, how your inverter handles excess power matters—both for your ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "electric bill"
      }), " and ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "utility compliance"
      }), "."]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "tldr-zero-export-vs-bi-directional",
      children: "TL;DR: Zero-Export vs. Bi-Directional"
    }), "\n", (0,jsx_runtime.jsxs)(_components.table, {
      children: [(0,jsx_runtime.jsx)(_components.thead, {
        children: (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Mode"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "How It Works"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Requires Net Metering?"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Risk Without Net Metering"
          })]
        })
      }), (0,jsx_runtime.jsxs)(_components.tbody, {
        children: [(0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Zero-Export (Anti-Export)"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Inverter uses a ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "CT clamp"
            }), " to throttle solar output so 0 W flows back to the grid"]
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "No"
            }), " (though LGU electrical permits may still apply locally)"]
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Safe"
            }), " from reverse-billing if CT clamp is installed and calibrated properly"]
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Bi-Directional (Export Enabled)"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Excess solar flows out to the grid and earns peso credits"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Yes"
            }), " (mandatory)"]
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "High Risk:"
            }), " Standard digital meters can ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "bill your exported power as consumption"
            }), ", inflating your bill!"]
          })]
        })]
      })]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "why-exporting-without-a-bi-directional-meter-backfires",
      children: "Why Exporting Without a Bi-Directional Meter Backfires"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Many first-time solar owners are shocked when their electric bill ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "stays the same or increases"
      }), " after installing solar without Zero-Export enabled."]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Standard digital utility meters"
        }), " in the Philippines are ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "unidirectional"
        }), "—they are programmed to count energy flowing in ", (0,jsx_runtime.jsx)(_components.em, {
          children: "either"
        }), " direction as ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "energy consumed"
        }), " (an anti-tampering feature)."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["If your inverter exports 300 kWh of excess solar through a standard meter, the meter may ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "add 300 kWh to your bill"
        }), " instead of subtracting it!"]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Fix:"
        }), " Until your bi-directional meter is physically installed by Meralco or your EC, ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Zero-Export (Anti-Export)"
        }), " must be enabled in your inverter settings, with the ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "CT (Current Transformer) clamp"
        }), " installed on the main incoming line before all house loads."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "understanding-guerilla-solar--utility-inspections",
      children: "Understanding \"Guerilla Solar\" & Utility Inspections"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Utilities like Meralco have increasingly warned against unregistered ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "\"guerilla solar\""
      }), " installations—systems connected to the grid without proper anti-islanding protection, permits, or utility notification."]
    }), "\n", (0,jsx_runtime.jsx)(_components.p, {
      children: "Key realities for Philippine homeowners:"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ol, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Why utilities care:"
        }), " Uncertified inverters without anti-islanding can back-feed power into dead lines during brownouts, endangering linemen, or cause voltage/harmonic instability on neighborhood transformers."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Sudden bill drops & meter upgrades:"
        }), " Utilities monitor sudden 70%–90% drops in monthly kWh consumption and periodically replace older meters with smart/unidirectional meters that block reverse flow."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Local LGU checks:"
        }), " Even if you run a ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Hybrid system with Zero-Export"
        }), " (no Net Metering), some city engineering offices (e.g., in Metro Manila) require a standard ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Electrical Permit"
        }), " for rooftop solar installations. Always check your LGU's local ordinance."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Why Hybrid inverters still draw ~0.2–1 kWh/day from the grid:"
        }), " Even with Zero-Export enabled, most grid-interactive hybrid inverters draw a tiny trickle of grid power (typically 20W–50W, or ~0.5–1.2 kWh/day) to stay synchronized and prevent accidental reverse export during sudden cloud/load changes. This is normal—and if you go 3+ months with 0 kWh on your utility bill without net metering, some DUs may flag the meter as inactive or faulty."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "common-beginner-mistakes-to-avoid",
      children: "Common Beginner Mistakes to Avoid"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Installing the CT clamp backwards or on the wrong wire:"
        }), " A reversed CT clamp causes the inverter to read export as import (or vice versa), leading to erratic battery charging and unexpected grid draw."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Disabling Zero-Export before the bi-directional meter is installed:"
        }), " Never turn on grid export until the utility has officially swapped your meter and issued your commissioning approval."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Using non-certified plug-in \"grid-tie\" microinverters:"
        }), " Cheap uncertified plug-in inverters lack proper anti-islanding and CT limiting—never use them on a Philippine residential panel."]
      }), "\n"]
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



/***/ }

}]);