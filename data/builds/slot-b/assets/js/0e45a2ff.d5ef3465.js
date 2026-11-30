"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[2886],{

/***/ 4476
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_02_hardware_pickers_01_inverters_guide_md_0e4_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-02-hardware-pickers-01-inverters-guide-md-0e4.json
const site_docs_02_hardware_pickers_01_inverters_guide_md_0e4_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"hardware-pickers/inverters-guide","title":"Inverters Guide: Solis, Deye, Growatt, Luxpower & More","description":"The inverter is the brain of your solar system—it converts DC power from your panels and batteries into 220V–230V AC power for your appliances, manages grid export/zero-export, and handles brownout switchover.","source":"@site/docs/02-hardware-pickers/01-inverters-guide.md","sourceDirName":"02-hardware-pickers","slug":"/hardware-pickers/inverters-guide","permalink":"/docs/hardware-pickers/inverters-guide","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":1,"frontMatter":{"sidebar_position":1},"sidebar":"tutorialSidebar","previous":{"title":"Hardware Pickers","permalink":"/docs/category/hardware-pickers"},"next":{"title":"Batteries Guide: Dyness, Pylontech, LVTopsun & DIY LiFePO4","permalink":"/docs/hardware-pickers/batteries-lifepo4-guide"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
;// ./docs/02-hardware-pickers/01-inverters-guide.md


const frontMatter = {
	sidebar_position: 1
};
const contentTitle = 'Inverters Guide: Solis, Deye, Growatt, Luxpower & More';

const assets = {

};



const toc = [{
  "value": "TL;DR: Who Should Pick What",
  "id": "tldr-who-should-pick-what",
  "level": 2
}, {
  "value": "Key Technical Specs to Check Before Buying",
  "id": "key-technical-specs-to-check-before-buying",
  "level": 2
}, {
  "value": "1. Low-Voltage (48V/51.2V) vs. High-Voltage (HV) Hybrids",
  "id": "1-low-voltage-48v512v-vs-high-voltage-hv-hybrids",
  "level": 3
}, {
  "value": "2. Transfer Time (UPS / Brownout Switchover)",
  "id": "2-transfer-time-ups--brownout-switchover",
  "level": 3
}, {
  "value": "3. Understanding &quot;Load / EPS / Backup&quot; vs. &quot;Grid&quot; Ports",
  "id": "3-understanding-load--eps--backup-vs-grid-ports",
  "level": 3
}, {
  "value": "4. PV Input Oversizing (DC/AC Ratio)",
  "id": "4-pv-input-oversizing-dcac-ratio",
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
        id: "inverters-guide-solis-deye-growatt-luxpower--more",
        children: "Inverters Guide: Solis, Deye, Growatt, Luxpower & More"
      })
    }), "\n", (0,jsx_runtime.jsx)(_components.p, {
      children: "The inverter is the brain of your solar system—it converts DC power from your panels and batteries into 220V–230V AC power for your appliances, manages grid export/zero-export, and handles brownout switchover."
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
            children: "Brand"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Best Known For"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Ecosystem & Battery Compatibility"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Typical PH Price (5–6 kW Hybrid)"
          }), (0,jsx_runtime.jsx)(_components.th, {
            style: {
              textAlign: "left"
            },
            children: "Who Should Pick It"
          })]
        })
      }), (0,jsx_runtime.jsxs)(_components.tbody, {
        children: [(0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Deye"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Most popular PH hybrid; dual MPPT, generator/smart load port"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Open (works with Dyness, Pylontech, LVTopsun, DIY JK/Seplos BMS)"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "₱55,000 – ₱80,000"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Most Filipino homeowners wanting flexibility, strong installer familiarity, and easy parallel expansion"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Solis"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Rock-solid reliability, quiet cooling, strong engineering docs"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Open (broad LiFePO4 BMS support, S6 series widely used)"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "₱52,000 – ₱75,000"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Homeowners prioritizing long-term stability, clean Meralco split-phase support, and proven grid-tie/hybrid performance"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Luxpower"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "High-value hybrid features, strong monitoring app, modular"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Open (great with DIY & rack-mount 51.2V LiFePO4)"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "₱45,000 – ₱68,000"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Budget-conscious hybrid builders and DIYers wanting solid software & BMS integration"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Growatt"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Affordable grid-tie & hybrid options, widespread availability"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Moderate (check specific model's BMS compatibility list)"
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "₱40,000 – ₱65,000"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Cost-sensitive Grid-Tie setups or standard residential hybrids with matched Growatt/supported batteries"
          })]
        }), (0,jsx_runtime.jsxs)(_components.tr, {
          children: [(0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "Huawei / Sungrow"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Enterprise-grade build, high-voltage battery ecosystems"
          }), (0,jsx_runtime.jsxs)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "Closed/Semi-closed"
            }), " (requires brand-matched HV batteries/Backup Box)"]
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: (0,jsx_runtime.jsx)(_components.strong, {
              children: "₱85,000 – ₱140,000+"
            })
          }), (0,jsx_runtime.jsx)(_components.td, {
            style: {
              textAlign: "left"
            },
            children: "Turnkey buyers who want a single-brand warranty and don't mind paying extra for proprietary batteries"
          })]
        })]
      })]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "key-technical-specs-to-check-before-buying",
      children: "Key Technical Specs to Check Before Buying"
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "1-low-voltage-48v512v-vs-high-voltage-hv-hybrids",
      children: "1. Low-Voltage (48V/51.2V) vs. High-Voltage (HV) Hybrids"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Low-Voltage (LV, 51.2V):"
        }), " Used by Deye, Solis (L-series), Luxpower, and SRNE. Allows you to use affordable, modular 5 kWh–16 kWh LiFePO4 batteries from multiple brands (Dyness, Pylontech, LVTopsun, or DIY cells)."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "High-Voltage (HV, 200V–500V):"
        }), " Used by Huawei, Sungrow, and certain Solis/Deye HV models. Slightly higher round-trip efficiency, but locks you into expensive proprietary battery modules."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "2-transfer-time-ups--brownout-switchover",
      children: "2. Transfer Time (UPS / Brownout Switchover)"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Look for a hybrid inverter with a ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "≤10 ms to 20 ms transfer time"
      }), "."]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["At ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "10 ms"
        }), ", desktop PCs, Wi-Fi routers, and inverter aircons usually ride through a brownout without rebooting."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["Cheap off-grid inverters or external ATS (Automatic Transfer Switch) setups can have a ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "500 ms–2 second"
        }), " blink, which will restart computers and TVs."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "3-understanding-load--eps--backup-vs-grid-ports",
      children: "3. Understanding \"Load / EPS / Backup\" vs. \"Grid\" Ports"
    }), "\n", (0,jsx_runtime.jsx)(_components.p, {
      children: "Different brands label their terminals differently, which often confuses beginners:"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Deye:"
        }), " ", (0,jsx_runtime.jsx)(_components.code, {
          children: "LOAD"
        }), " = Backup/Essential loads (stays on during brownout); ", (0,jsx_runtime.jsx)(_components.code, {
          children: "GRID"
        }), " = Grid-only loads + utility connection."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Solis:"
        }), " ", (0,jsx_runtime.jsx)(_components.code, {
          children: "BACKUP"
        }), " = Essential loads; ", (0,jsx_runtime.jsx)(_components.code, {
          children: "GRID"
        }), " = Non-backup home loads + utility connection."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Huawei:"
        }), " Requires an external ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Backup Box / SmartGuard"
        }), " accessory to enable brownout backup."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "4-pv-input-oversizing-dcac-ratio",
      children: "4. PV Input Oversizing (DC/AC Ratio)"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["It is completely normal—and recommended in the Philippines—to install ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "20% to 30% more panel wattage (kWp)"
      }), " than your inverter's AC rating (kW). For example, pairing ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "7.5–8.0 kWp"
      }), " of panels with a ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "6 kW"
      }), " hybrid inverter improves morning, late-afternoon, and rainy-day harvest without harming the inverter—as long as you ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "never exceed the inverter's Maximum PV Open-Circuit Voltage (Voc)"
      }), "."]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "common-beginner-mistakes-to-avoid",
      children: "Common Beginner Mistakes to Avoid"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Buying an undersized inverter for heavy inductive/resistive loads:"
        }), " A 3 kW or 5 kW inverter cannot run a 5.5 kW instant shower heater plus a 1.5 HP aircon simultaneously on backup. Put heavy, non-essential loads on the ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "Grid"
        }), " side."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Exceeding Max PV Voltage (Voc):"
        }), " Putting too many high-wattage panels in a single series string can exceed 500V–550V on cool, sunny mornings and permanently fry the MPPT board."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Ignoring IP Rating & Placement:"
        }), " Even IP65 inverters suffer accelerated thermal derating if mounted in direct afternoon sun. Always install inverters in a shaded, ventilated area (garage, lanai, or louvered aluminum enclosure)."]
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