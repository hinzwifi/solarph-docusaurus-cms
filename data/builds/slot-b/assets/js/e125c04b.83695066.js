"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[3821],{

/***/ 3993
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_05_troubleshooting_and_faqs_01_common_errors_and_quirks_md_e12_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-05-troubleshooting-and-faqs-01-common-errors-and-quirks-md-e12.json
const site_docs_05_troubleshooting_and_faqs_01_common_errors_and_quirks_md_e12_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"troubleshooting-and-faqs/common-errors-and-quirks","title":"Common Errors, Quirks & Maintenance FAQs","description":"Even a brand-new solar installation can exhibit confusing behavior if a homeowner doesn\'t know what is normal versus what indicates a wiring or sizing fault.","source":"@site/docs/05-troubleshooting-and-faqs/01-common-errors-and-quirks.md","sourceDirName":"05-troubleshooting-and-faqs","slug":"/troubleshooting-and-faqs/common-errors-and-quirks","permalink":"/docs/troubleshooting-and-faqs/common-errors-and-quirks","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":1,"frontMatter":{"sidebar_position":1},"sidebar":"tutorialSidebar","previous":{"title":"Troubleshooting & FAQs","permalink":"/docs/category/troubleshooting--faqs"},"next":{"title":"Grounding, SPDs & Battery BMS Settings","permalink":"/docs/troubleshooting-and-faqs/grounding-spd-and-bms"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
;// ./docs/05-troubleshooting-and-faqs/01-common-errors-and-quirks.md


const frontMatter = {
	sidebar_position: 1
};
const contentTitle = 'Common Errors, Quirks & Maintenance FAQs';

const assets = {

};



const toc = [{
  "value": "TL;DR: Quick Symptom-to-Fix Lookup",
  "id": "tldr-quick-symptom-to-fix-lookup",
  "level": 2
}, {
  "value": "Detailed Troubleshooting Guide",
  "id": "detailed-troubleshooting-guide",
  "level": 2
}, {
  "value": "1. LED Lights Partially ON When Switched Off (&quot;Ghost Voltage&quot;)",
  "id": "1-led-lights-partially-on-when-switched-off-ghost-voltage",
  "level": 3
}, {
  "value": "2. Brownout Switchover Trips &amp; ATS Chattering",
  "id": "2-brownout-switchover-trips--ats-chattering",
  "level": 3
}, {
  "value": "3. Shading &amp; Dust Losses (Why Cleaning Matters)",
  "id": "3-shading--dust-losses-why-cleaning-matters",
  "level": 3
}, {
  "value": "4. Rainy Day &amp; Typhoon Expectations",
  "id": "4-rainy-day--typhoon-expectations",
  "level": 3
}];
function _createMdxContent(props) {
  const _components = {
    h1: "h1",
    h2: "h2",
    h3: "h3",
    header: "header",
    li: "li",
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
        id: "common-errors-quirks--maintenance-faqs",
        children: "Common Errors, Quirks & Maintenance FAQs"
      })
    }), "\n", (0,jsx_runtime.jsx)(_components.p, {
      children: "Even a brand-new solar installation can exhibit confusing behavior if a homeowner doesn't know what is normal versus what indicates a wiring or sizing fault."
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "tldr-quick-symptom-to-fix-lookup",
      children: "TL;DR: Quick Symptom-to-Fix Lookup"
    }), "\n", (0,jsx_runtime.jsxs)(_components.table, {
      children: [(0,jsx_runtime.jsx)(_components.thead, {
        children: (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Symptom"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Most Likely Cause"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Quick Fix / Action"
          })]
        })
      }), (0,jsx_runtime.jsxs)(_components.tbody, {
        children: [(0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "LED lights stay dimly lit when switched off"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Phantom/ghost voltage from unswitched neutral or Meralco L1/L2 split-phase floating voltage"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Check Neutral-Ground bonding, install a ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "2-pole switch"
            }), " or small ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "load resistor/snubber"
            }), " across the LED driver"]
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Whole house blinks or trips for 1 sec on brownout"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Slow external ATS, or inverter ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "UPS/EPS transfer"
            }), " overloaded by heavy appliances"]
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Move heavy loads (shower heater, big non-inverter AC) to the ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "Grid"
            }), " side; enable inverter ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "UPS mode"
            }), " (<10ms)"]
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Production drops 25–40% below rated kWp"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Construction/road dust, bird droppings, or partial ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "shading"
            }), " from neighbor's firewall"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Clean panels with soft water/brush early morning; check string shading at 10 AM–2 PM"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Utility bill stays high despite good solar output"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Zero-Export"
            }), " disabled without bi-directional meter, or reversed ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "CT clamp"
            })]
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Verify CT clamp arrow points toward the grid/inverter per manual & enable ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "Zero-Export"
            })]
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Inverter trips when shower heater turns on"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Instantaneous water heater (3.5–5.5 kW) + existing loads exceed 5–6 kW inverter capacity"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Wire water heaters to the ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "Grid-only"
            }), " panel (outside the inverter's Backup/EPS port)"]
          })]
        })]
      })]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "detailed-troubleshooting-guide",
      children: "Detailed Troubleshooting Guide"
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "1-led-lights-partially-on-when-switched-off-ghost-voltage",
      children: "1. LED Lights Partially ON When Switched Off (\"Ghost Voltage\")"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["In Philippine homes—especially on Meralco's ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "L1–L2 split-phase"
      }), " supply—single-pole wall switches only cut one hot leg while the other leg remains live at ~110V–120V to ground. Low-wattage LED strips, dome lights, and chandeliers can glow faintly from tiny capacitive coupling."]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Is it dangerous?"
        }), " Usually no, but it is annoying and can shorten cheap LED driver lifespans."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "How to fix:"
        }), " Have a licensed electrician check inverter Neutral-to-Ground (N-PE) bonding settings, replace single-pole switches on affected fixtures with ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "double-pole switches"
        }), ", or add an RC snubber/bleeder resistor."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "2-brownout-switchover-trips--ats-chattering",
      children: "2. Brownout Switchover Trips & ATS Chattering"
    }), "\n", (0,jsx_runtime.jsx)(_components.p, {
      children: "If your system uses an external Automatic Transfer Switch (ATS) that chatters or switches back to the grid even when your battery is at 35%+:"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["Check the inverter's ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Grid Charge / Low-Battery Cutoff"
        }), " voltage vs. SOC settings."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["If the inverter is set to ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Lead-Acid / Voltage mode"
        }), " instead of ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "BMS Lithium mode"
        }), ", voltage sag under a heavy AC compressor start can falsely trigger a low-battery transfer."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "3-shading--dust-losses-why-cleaning-matters",
      children: "3. Shading & Dust Losses (Why Cleaning Matters)"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Shading:"
        }), " Even shading ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "10%–15% of a single panel"
        }), " (e.g., from a neighbor's new firewall or water tank) can drop an entire series string's output by ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "40%–60%"
        }), " unless bypass diodes or optimizers mitigate it."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Soiling:"
        }), " Nearby construction dust, pollen, or bird droppings can cut daily harvest by ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "20%–30%"
        }), ". Clean panels ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "every 3–6 months"
        }), " (or monthly during dry/dusty summer) using plain water and a soft microfiber mop ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "early in the morning or late afternoon"
        }), "—never spray cold water onto blazing hot panels at noon, as thermal shock can crack glass!"]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "4-rainy-day--typhoon-expectations",
      children: "4. Rainy Day & Typhoon Expectations"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Overcast / Rainy Days:"
        }), " Expect ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "15% to 40%"
        }), " of your sunny-day harvest (e.g., a 6 kWp array dropping from 24 kWh/day to 5–10 kWh/day). Use the grid to top up batteries to 80–100% before an incoming typhoon so you have full backup power if lines go down."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Should you take panels down before a typhoon?"
        }), " ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "No."
        }), " Properly engineered rails anchored to structural purlins are rated for typhoon wind loads. Repeatedly unmounting panels risks damaging roof waterproofing, MC4 connectors, and panel frames. Instead, inspect clamp torque and roof flashings annually before typhoon season."]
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