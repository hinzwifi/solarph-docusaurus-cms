"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[1096],{

/***/ 9011
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_05_troubleshooting_and_faqs_02_grounding_spd_and_bms_md_67f_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-05-troubleshooting-and-faqs-02-grounding-spd-and-bms-md-67f.json
const site_docs_05_troubleshooting_and_faqs_02_grounding_spd_and_bms_md_67f_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"troubleshooting-and-faqs/grounding-spd-and-bms","title":"Grounding, SPDs & Battery BMS Settings","description":"Most catastrophic solar failures—from fried inverter MPPT boards after a thunderstorm to electrical fires—trace back to skipped grounding, missing Surge Protection Devices (SPDs), or misconfigured BMS settings.","source":"@site/docs/05-troubleshooting-and-faqs/02-grounding-spd-and-bms.md","sourceDirName":"05-troubleshooting-and-faqs","slug":"/troubleshooting-and-faqs/grounding-spd-and-bms","permalink":"/docs/troubleshooting-and-faqs/grounding-spd-and-bms","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":2,"frontMatter":{"sidebar_position":2},"sidebar":"tutorialSidebar","previous":{"title":"Common Errors, Quirks & Maintenance FAQs","permalink":"/docs/troubleshooting-and-faqs/common-errors-and-quirks"},"next":{"title":"Home Assistant Guide","permalink":"/docs/category/home-assistant-guide"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
;// ./docs/05-troubleshooting-and-faqs/02-grounding-spd-and-bms.md


const frontMatter = {
	sidebar_position: 2
};
const contentTitle = 'Grounding, SPDs & Battery BMS Settings';

const assets = {

};



const toc = [{
  "value": "TL;DR: Mandatory Protection &amp; BMS Checklist",
  "id": "tldr-mandatory-protection--bms-checklist",
  "level": 2
}, {
  "value": "1. Grounding: Never Let an Installer Skip This",
  "id": "1-grounding-never-let-an-installer-skip-this",
  "level": 2
}, {
  "value": "2. Meralco Split-Phase (L1, L2, N) Wiring Notes",
  "id": "2-meralco-split-phase-l1-l2-n-wiring-notes",
  "level": 2
}, {
  "value": "3. Essential Battery BMS &amp; Inverter Settings",
  "id": "3-essential-battery-bms--inverter-settings",
  "level": 2
}, {
  "value": "Common Beginner Mistakes to Avoid",
  "id": "common-beginner-mistakes-to-avoid",
  "level": 2
}];
function _createMdxContent(props) {
  const _components = {
    code: "code",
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
        id: "grounding-spds--battery-bms-settings",
        children: "Grounding, SPDs & Battery BMS Settings"
      })
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Most catastrophic solar failures—from fried inverter MPPT boards after a thunderstorm to electrical fires—trace back to skipped ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "grounding"
      }), ", missing ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "Surge Protection Devices (SPDs)"
      }), ", or misconfigured ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "BMS"
      }), " settings."]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "tldr-mandatory-protection--bms-checklist",
      children: "TL;DR: Mandatory Protection & BMS Checklist"
    }), "\n", (0,jsx_runtime.jsxs)(_components.table, {
      children: [(0,jsx_runtime.jsx)(_components.thead, {
        children: (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Protection / Setting"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Recommended PH Standard"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Why It Matters"
          })]
        })
      }), (0,jsx_runtime.jsxs)(_components.tbody, {
        children: [(0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Grounding System"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: ["Dedicated ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "10 ft × 5/8\" copper-coated ground rod"
            }), " bonded to panel frames, rails, inverter chassis, and SPDs"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Prevents lethal touch voltage on metal roofs & gives lightning surges a safe path to earth"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "DC & AC SPDs"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Type 2 DC SPD"
            }), " (600V/1000V) per PV string + ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "Type 2 AC SPD"
            }), " (275V/385V) on inverter AC side"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Protects expensive inverter electronics from nearby lightning & utility grid switching surges"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Battery BMS Comms"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "CANbus / RS485"
            }), " cable connected between LiFePO4 battery and inverter (Protocol matched)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Allows accurate SOC% reading, cell-level overcharge/overdischarge protection, and proper charge current limits"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Recommended SOC Limits"
            })
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Grid-Tie Backup / Hybrid:"
            }), " Stop discharge at ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "20% SOC"
            }), " (10%–15% emergency reserve)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Maximizes 10+ year LiFePO4 cycle life while keeping brownout reserve"
          })]
        })]
      })]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "1-grounding-never-let-an-installer-skip-this",
      children: "1. Grounding: Never Let an Installer Skip This"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Some budget installers claim ", (0,jsx_runtime.jsx)(_components.em, {
        children: "\"you don't need a ground rod because we installed surge protectors.\""
      }), " ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "That is dangerously false."
      })]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["An ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "SPD works by shunting high-voltage spikes to the ground"
        }), ". Without a physical ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "grounding rod"
        }), " and low-resistance earth path, an SPD has nowhere to dump surge energy—leaving your inverter unprotected."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "What must be grounded:"
        }), "\n", (0,jsx_runtime.jsxs)(_components.ol, {
          children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: ["Solar panel aluminum frames and mounting rails (using proper ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "grounding lugs"
            }), " and ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "6 mm²–10 mm²"
            }), " green/yellow copper ground wire)"]
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: ["Inverter metal chassis (", (0,jsx_runtime.jsx)(_components.code, {
              children: "PE"
            }), " terminal)"]
          }), "\n", (0,jsx_runtime.jsx)(_components.li, {
            children: "Combiner box metal enclosure and SPD ground terminals"
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: ["Dedicated ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "10 ft × 5/8\" copper-coated ground rod"
            }), " driven into moist soil (or bonded properly to the home's main grounding electrode per PEC)."]
          }), "\n"]
        }), "\n"]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "2-meralco-split-phase-l1-l2-n-wiring-notes",
      children: "2. Meralco Split-Phase (L1, L2, N) Wiring Notes"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["In many Meralco-served homes, the service drop is ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "230V Split-Phase (L1 = 115V to ground, L2 = 115V to ground, N = 0V)"
      }), "."]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["Standard single-phase hybrid inverters expect ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "L (230V), N (0V), and PE"
        }), "."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["Always follow the ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "official manufacturer wiring guide"
        }), " (e.g., Solis/Deye PH split-phase technical notes) for neutral-to-earth bonding and breaker pole selection (", (0,jsx_runtime.jsx)(_components.strong, {
          children: "2-pole AC breakers"
        }), " are mandatory when both L1 and L2 are hot!). Never use a single-pole breaker on a split-phase hot leg."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "3-essential-battery-bms--inverter-settings",
      children: "3. Essential Battery BMS & Inverter Settings"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["When commissioning a ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "51.2V (16S) LiFePO4"
      }), " battery (Dyness, Pylontech, LVTopsun, or DIY JK/Seplos BMS):"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ol, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Use Lithium / BMS Comms Mode (CAN or RS485):"
        }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
          children: ["\n", (0,jsx_runtime.jsx)(_components.li, {
            children: "Avoid \"Voltage Mode\" if your battery supports BMS communication. Lithium voltage curves are very flat between 20% and 90% SOC, making voltage-only percentage estimates inaccurate."
          }), "\n"]
        }), "\n"]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Safe Voltage Guardrails (16S 51.2V LiFePO4):"
        }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
          children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Bulk / Absorption Voltage:"
            }), " ", (0,jsx_runtime.jsx)(_components.code, {
              children: "56.0V – 56.8V"
            }), " (3.50V–3.55V per cell; avoids stressing cells at 3.65V)"]
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Float Voltage:"
            }), " ", (0,jsx_runtime.jsx)(_components.code, {
              children: "54.0V – 54.4V"
            }), " (3.375V–3.40V per cell)"]
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Shutdown / Low-Voltage Cutoff:"
            }), " ", (0,jsx_runtime.jsx)(_components.code, {
              children: "48.0V – 49.6V"
            }), " (3.00V–3.10V per cell)"]
          }), "\n"]
        }), "\n"]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "State of Charge (SOC) Targets:"
        }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
          children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Daily Grid-Switchover (On-Grid Hybrid):"
            }), " ", (0,jsx_runtime.jsx)(_components.code, {
              children: "20% SOC"
            }), " (uses 80% of battery daily for long life)."]
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Brownout Reserve:"
            }), " Keep ", (0,jsx_runtime.jsx)(_components.code, {
              children: "15%–20% SOC"
            }), " reserved if you live in an area with frequent night brownouts, or enable ", (0,jsx_runtime.jsx)(_components.strong, {
              children: "\"Grid Charge\""
            }), " ahead of forecasted typhoons to hold the battery at 80%–100%."]
          }), "\n"]
        }), "\n"]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "common-beginner-mistakes-to-avoid",
      children: "Common Beginner Mistakes to Avoid"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Inserting bare stranded wire into breakers:"
        }), " Always crimp ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "copper ferrules/lugs"
        }), " and torque terminals to spec. Loose terminals cause arcing and fires."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Using AC breakers on DC PV strings:"
        }), " DC arcs do not self-extinguish like AC arcs. Always use ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "polarized/non-polarized DC-rated MCBs/MCCBs and DC fuses"
        }), " on PV and battery circuits."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Turning off BMS communication after an alarm:"
        }), " If a battery alarms, read the BMS fault code (cell overvoltage, temperature, or imbalance) rather than switching the inverter to \"Use Battery Voltage\" to bypass the warning."]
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