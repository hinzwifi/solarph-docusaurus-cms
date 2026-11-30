"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[740],{

/***/ 5504
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_02_hardware_pickers_02_batteries_lifepo_4_guide_md_c2f_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-02-hardware-pickers-02-batteries-lifepo-4-guide-md-c2f.json
const site_docs_02_hardware_pickers_02_batteries_lifepo_4_guide_md_c2f_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"hardware-pickers/batteries-lifepo4-guide","title":"Batteries Guide: Dyness, Pylontech, LVTopsun & DIY LiFePO4","description":"Batteries are usually the most expensive single line item in a hybrid solar quote. Fortunately, LiFePO4 (Lithium Iron Phosphate / LFP) chemistry has replaced lead-acid as the Philippine standard, offering 4,000–6,000+ cycles (10+ years of daily cycling) and far better thermal safety.","source":"@site/docs/02-hardware-pickers/02-batteries-lifepo4-guide.md","sourceDirName":"02-hardware-pickers","slug":"/hardware-pickers/batteries-lifepo4-guide","permalink":"/docs/hardware-pickers/batteries-lifepo4-guide","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":2,"frontMatter":{"sidebar_position":2},"sidebar":"tutorialSidebar","previous":{"title":"Inverters Guide: Solis, Deye, Growatt, Luxpower & More","permalink":"/docs/hardware-pickers/inverters-guide"},"next":{"title":"Tier-1 Solar Panels Guide","permalink":"/docs/hardware-pickers/tier-1-solar-panels"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
;// ./docs/02-hardware-pickers/02-batteries-lifepo4-guide.md


const frontMatter = {
	sidebar_position: 2
};
const contentTitle = 'Batteries Guide: Dyness, Pylontech, LVTopsun & DIY LiFePO4';

const assets = {

};



const toc = [{
  "value": "TL;DR: Who Should Pick What",
  "id": "tldr-who-should-pick-what",
  "level": 2
}, {
  "value": "Essential Battery Math for Beginners",
  "id": "essential-battery-math-for-beginners",
  "level": 2
}, {
  "value": "1. Nameplate kWh vs. Usable kWh",
  "id": "1-nameplate-kwh-vs-usable-kwh",
  "level": 3
}, {
  "value": "2. How Many Aircons Can One 16 kWh Battery Run Overnight?",
  "id": "2-how-many-aircons-can-one-16-kwh-battery-run-overnight",
  "level": 3
}, {
  "value": "3. Lead-Acid / Gel vs. LiFePO4",
  "id": "3-lead-acid--gel-vs-lifepo4",
  "level": 3
}, {
  "value": "Common Beginner Mistakes to Avoid",
  "id": "common-beginner-mistakes-to-avoid",
  "level": 2
}];
function _createMdxContent(props) {
  const _components = {
    code: "code",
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
        id: "batteries-guide-dyness-pylontech-lvtopsun--diy-lifepo4",
        children: "Batteries Guide: Dyness, Pylontech, LVTopsun & DIY LiFePO4"
      })
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Batteries are usually the most expensive single line item in a hybrid solar quote. Fortunately, ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "LiFePO4 (Lithium Iron Phosphate / LFP)"
      }), " chemistry has replaced lead-acid as the Philippine standard, offering ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "4,000–6,000+ cycles"
      }), " (10+ years of daily cycling) and far better thermal safety."]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "tldr-who-should-pick-what",
      children: "TL;DR: Who Should Pick What"
    }), "\n", (0,jsx_runtime.jsxs)(_components.table, {
      children: [(0,jsx_runtime.jsx)(_components.thead, {
        children: (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Option"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Typical Capacity (51.2V)"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Approx. 2026 PH Price"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Warranty & Support"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Best For"
          })]
        })
      }), (0,jsx_runtime.jsxs)(_components.tbody, {
        children: [(0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Pylontech"
            }), " (e.g., US5000 / Fidus Plus)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "4.8 kWh – 16 kWh"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "₱65,000 – ₱125,000+"
            }), " (5–16 kWh)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "7–10 years; Tier-1 global track record"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Buyers wanting maximum peace of mind, strict BMS quality, and proven longevity"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Dyness"
            }), " (e.g., Powerbox / DL5.0C / 16 kWh)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "5.12 kWh – 16 kWh"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "₱55,000 – ₱115,000"
            }), " (5–16 kWh)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "5–10 years; very common PH distributor stock"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Mainstream hybrid setups (Deye/Solis) wanting great price-to-warranty balance"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "LVTopsun"
            }), " (e.g., G4 15–16 kWh)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "5.12 kWh – 16 kWh"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "₱48,000 – ₱105,000"
            }), " (5–16 kWh)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "5 years; widely stocked by PH installers"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Value-focused homeowners buying turnkey 15–16 kWh wall/floor-standing packs"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "DIY / Assembled LiFePO4"
            }), " (EVE/CATL 280Ah–314Ah + JK/Seplos BMS)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "14.3 kWh – 16.1 kWh"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "₱60,000 – ₱85,000"
            }), " (cells + BMS + box)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Cell-level only (no turnkey local RMA)"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Technically savvy DIYers who understand cell top-balancing, DC MCCBs, and BMS tuning"
          })]
        })]
      })]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "essential-battery-math-for-beginners",
      children: "Essential Battery Math for Beginners"
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "1-nameplate-kwh-vs-usable-kwh",
      children: "1. Nameplate kWh vs. Usable kWh"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["A ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "51.2V 314Ah"
      }), " battery has a nameplate capacity of ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "16.07 kWh"
      }), " (", (0,jsx_runtime.jsx)(_components.code, {
        children: "51.2V × 314Ah ≈ 16,076 Wh"
      }), ").\nHowever, to preserve battery lifespan, you should avoid draining LiFePO4 cells to 0% every night."]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["Most PH installers set ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Depth of Discharge (DoD) to 80%"
        }), " (stopping discharge at ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "20% SOC"
        }), ")."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Real usable capacity of a 16 kWh battery:"
        }), " ", (0,jsx_runtime.jsx)(_components.code, {
          children: "16.07 kWh × 0.80 ≈ 12.8 kWh"
        }), " (around ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "11.5–12 kWh"
        }), " after inverter DC-to-AC conversion losses)."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "2-how-many-aircons-can-one-16-kwh-battery-run-overnight",
      children: "2. How Many Aircons Can One 16 kWh Battery Run Overnight?"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Assuming an overnight window from ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "6:00 PM to 6:00 AM (12 hours)"
      }), ":"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "1× 1.5 HP Inverter AC"
        }), " (well-insulated room set at 25°C) + ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "1× Inverter Fridge + Lights/Fans/Router"
        }), ": ~", (0,jsx_runtime.jsx)(_components.strong, {
          children: "8–11 kWh"
        }), " overnight → ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "1× 16 kWh battery"
        }), " comfortably lasts until sunrise."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "2× 1.5 HP Inverter ACs"
        }), " running all night: ~", (0,jsx_runtime.jsx)(_components.strong, {
          children: "14–18 kWh"
        }), " overnight → A single 16 kWh battery will typically hit 20% SOC around ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "2:00 AM – 3:00 AM"
        }), " and switch back to the grid unless you install ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "2× 16 kWh batteries (32 kWh)"
        }), "."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "3-lead-acid--gel-vs-lifepo4",
      children: "3. Lead-Acid / Gel vs. LiFePO4"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Avoid lead-acid, AGM, or gel batteries for daily solar cycling. They can only be discharged to 50% DoD safely, degrade in 1–2 years in Philippine heat, and cost ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "more per usable kWh over 5 years"
      }), " than LiFePO4."]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "common-beginner-mistakes-to-avoid",
      children: "Common Beginner Mistakes to Avoid"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Buying a \"5 kWh\" battery expecting all-night aircon:"
        }), " A 5.12 kWh pack (4 kWh usable) is only enough for ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "lights, Wi-Fi, fans, TV, and a refrigerator"
        }), " during a brownout—or ~3–4 hours of a single small inverter AC."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Skipping the DC Breaker / MCCB:"
        }), " Every 51.2V battery bank needs a properly rated ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "DC MCCB (e.g., 125A–250A)"
        }), " and appropriately sized battery cables (typically ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "25 mm² to 50 mm²"
        }), " depending on inverter draw) between the battery and inverter."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Placing batteries in cramped, unventilated closets:"
        }), " Heat is the enemy of battery longevity. Keep batteries indoors in a cool, ventilated utility room or shaded outdoor area (never in direct rain or sun)."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Forgetting physical weight:"
        }), " A 16 kWh (314Ah) or 30 kWh (600Ah) LiFePO4 unit weighs ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "115 kg to 240+ kg"
        }), ". Plan floor placement and delivery access before installation day."]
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