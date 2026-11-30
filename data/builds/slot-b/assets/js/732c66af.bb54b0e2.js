"use strict";
(Array.isArray(globalThis["webpackChunksolarph_docs"]) ? globalThis["webpackChunksolarph_docs"] : (globalThis["webpackChunksolarph_docs"] = [])).push([[9605],{

/***/ 4997
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  assets: () => (/* binding */ assets),
  contentTitle: () => (/* binding */ contentTitle),
  "default": () => (/* binding */ MDXContent),
  frontMatter: () => (/* binding */ frontMatter),
  metadata: () => (/* reexport */ site_docs_01_start_here_03_sizing_your_system_mdx_732_namespaceObject),
  toc: () => (/* binding */ toc)
});

;// ./.docusaurus/docusaurus-plugin-content-docs/default/site-docs-01-start-here-03-sizing-your-system-mdx-732.json
const site_docs_01_start_here_03_sizing_your_system_mdx_732_namespaceObject = /*#__PURE__*/JSON.parse('{"id":"start-here/sizing-your-system","title":"Sizing Your Solar System","description":"Before requesting quotes from installers, calculate your actual kWh demand and understand when you use electricity. Two houses with the same ₱12,000 monthly bill may need completely different setups depending on daytime vs. nighttime aircon use.","source":"@site/docs/01-start-here/03-sizing-your-system.mdx","sourceDirName":"01-start-here","slug":"/start-here/sizing-your-system","permalink":"/docs/start-here/sizing-your-system","draft":false,"unlisted":false,"tags":[],"version":"current","sidebarPosition":1,"frontMatter":{"sidebar_position":1,"title":"Sizing Your Solar System","comments_enabled":true},"sidebar":"tutorialSidebar","previous":{"title":"Start Here Guides","permalink":"/docs/category/start-here-guides"},"next":{"title":"Listing down Consumption","permalink":"/docs/start-here/listing-down-consumption"}}');
// EXTERNAL MODULE: ./node_modules/react/jsx-runtime.js
var jsx_runtime = __webpack_require__(4848);
// EXTERNAL MODULE: ./node_modules/@mdx-js/react/lib/index.js
var lib = __webpack_require__(8453);
// EXTERNAL MODULE: ./node_modules/react/index.js
var react = __webpack_require__(6540);
;// ./src/components/SolarSizingCalculator.module.css
// extracted by mini-css-extract-plugin
/* harmony default export */ const SolarSizingCalculator_module = ({"wrapper":"wrapper_o1MY","header":"header_a82r","title":"title_iCfo","subtitle":"subtitle_Pcus","grid":"grid_PpbM","controls":"controls_c0Kq","field":"field_Brkz","labelRow":"labelRow_RhOO","valueBadge":"valueBadge_RHS3","range":"range_D83s","numberInput":"numberInput_R305","buttonGroup":"buttonGroup_jbug","optionBtn":"optionBtn_KLw_","optionBtnActive":"optionBtnActive_zN9J","results":"results_FvIo","recTypeBox":"recTypeBox_IZkJ","recLabel":"recLabel_jnVY","recValue":"recValue__tN8","metricsGrid":"metricsGrid_j8zs","metricCard":"metricCard_M_r0","metricTitle":"metricTitle_kDLl","metricNumber":"metricNumber_tlaU","metricSub":"metricSub_wV_D","costCard":"costCard_LndY","notice":"notice_VjUR","footnote":"footnote_xfCf"});
;// ./src/components/SolarSizingCalculator.tsx
const PV_TIERS=[3,5,6,8,10,12,16,20,25];const BATTERY_TIERS=[5,10,16,20,32,48];function snapToTier(value,tiers){for(const tier of tiers){if(value<=tier){return tier;}}return tiers[tiers.length-1];}function formatPeso(amount){return`₱${Math.round(amount).toLocaleString('en-PH')}`;}function SolarSizingCalculator(){const[monthlyBill,setMonthlyBill]=(0,react.useState)(10000);const[ratePerKwh,setRatePerKwh]=(0,react.useState)(14.5);const[daytimeShare,setDaytimeShare]=(0,react.useState)(45);const[brownoutFreq,setBrownoutFreq]=(0,react.useState)('occasional');const result=(0,react.useMemo)(()=>{const safeBill=Math.max(1000,Math.min(100000,monthlyBill||1000));const safeRate=Math.max(8,Math.min(25,ratePerKwh||14.5));const monthlyKwh=safeBill/safeRate;const dailyKwh=monthlyKwh/30;const daytimePct=daytimeShare/100;const nighttimeKwh=dailyKwh*(1-daytimePct);// Average PH yield ~3.8 kWh/kWp/day after thermal, shading & inverter losses
const rawKwp=dailyKwh/3.8;const recommendedKwp=snapToTier(rawKwp,PV_TIERS);const needsBattery=brownoutFreq!=='rare'||daytimeShare<60;let setupType='Hybrid System (with LiFePO4 Battery)';if(!needsBattery){setupType='Grid-Tie System (Net Metering Ready)';}else if(brownoutFreq==='frequent'){setupType='Hybrid System (High-Reserve Battery)';}let recommendedBatteryKwh=0;if(needsBattery){const reserveMultiplier=brownoutFreq==='frequent'?1.25:1.0;const rawBattery=nighttimeKwh*reserveMultiplier/0.8;// 80% DoD
recommendedBatteryKwh=snapToTier(Math.max(4,rawBattery),BATTERY_TIERS);}// 2026 PH Turnkey Cost Benchmarks
const pvLowPerKwp=needsBattery?34000:38000;const pvHighPerKwp=needsBattery?44000:48000;const battLowPerKwh=8000;const battHighPerKwh=10500;const costLow=recommendedKwp*pvLowPerKwp+recommendedBatteryKwh*battLowPerKwh;const costHigh=recommendedKwp*pvHighPerKwp+recommendedBatteryKwh*battHighPerKwh;// Realistic bill offset (Grid-tie without battery offsets daytime + ~55% net metering; Hybrid offsets 75-90%)
const offsetRatio=needsBattery?0.82:daytimePct+(1-daytimePct)*0.55;const estMonthlySavings=Math.min(safeBill*0.92,safeBill*offsetRatio);const avgCost=(costLow+costHigh)/2;const paybackYears=estMonthlySavings>0?avgCost/(estMonthlySavings*12):0;return{monthlyKwh:Math.round(monthlyKwh),dailyKwh:dailyKwh.toFixed(1),nighttimeKwh:nighttimeKwh.toFixed(1),recommendedKwp,recommendedBatteryKwh,setupType,costLow,costHigh,estMonthlySavings,paybackYears:paybackYears.toFixed(1),isLowBill:safeBill<4000};},[monthlyBill,ratePerKwh,daytimeShare,brownoutFreq]);return/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.wrapper,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.header,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("h3",{className:SolarSizingCalculator_module.title,children:"PH Solar Sizing & Cost Estimator"}),/*#__PURE__*/(0,jsx_runtime.jsx)("p",{className:SolarSizingCalculator_module.subtitle,children:"Estimate your ideal solar array (kWp), LiFePO4 battery (kWh), and 2026 Philippine turnkey budget."})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.grid,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.controls,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.field,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.labelRow,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("label",{htmlFor:"monthly-bill",children:"Monthly Electric Bill (\u20B1)"}),/*#__PURE__*/(0,jsx_runtime.jsx)("span",{className:SolarSizingCalculator_module.valueBadge,children:formatPeso(monthlyBill)})]}),/*#__PURE__*/(0,jsx_runtime.jsx)("input",{id:"monthly-bill",type:"range",min:1500,max:40000,step:500,value:monthlyBill,onChange:e=>setMonthlyBill(Number(e.target.value)),className:SolarSizingCalculator_module.range}),/*#__PURE__*/(0,jsx_runtime.jsx)("input",{type:"number",min:1000,max:100000,step:500,value:monthlyBill,onChange:e=>setMonthlyBill(Number(e.target.value)),className:SolarSizingCalculator_module.numberInput,"aria-label":"Monthly Electric Bill in Pesos"})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.field,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.labelRow,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("label",{htmlFor:"rate-kwh",children:"Utility Rate (\u20B1/kWh)"}),/*#__PURE__*/(0,jsx_runtime.jsxs)("span",{className:SolarSizingCalculator_module.valueBadge,children:["\u20B1",ratePerKwh.toFixed(2),"/kWh"]})]}),/*#__PURE__*/(0,jsx_runtime.jsx)("input",{id:"rate-kwh",type:"range",min:10,max:20,step:0.5,value:ratePerKwh,onChange:e=>setRatePerKwh(Number(e.target.value)),className:SolarSizingCalculator_module.range})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.field,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.labelRow,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("label",{htmlFor:"daytime-share",children:"Daytime vs. Nighttime Usage"}),/*#__PURE__*/(0,jsx_runtime.jsxs)("span",{className:SolarSizingCalculator_module.valueBadge,children:[daytimeShare,"% Day / ",100-daytimeShare,"% Night"]})]}),/*#__PURE__*/(0,jsx_runtime.jsx)("input",{id:"daytime-share",type:"range",min:20,max:80,step:5,value:daytimeShare,onChange:e=>setDaytimeShare(Number(e.target.value)),className:SolarSizingCalculator_module.range})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.field,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.labelRow,children:/*#__PURE__*/(0,jsx_runtime.jsx)("span",{children:"Brownout Frequency"})}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.buttonGroup,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("button",{type:"button",onClick:()=>setBrownoutFreq('rare'),className:`${SolarSizingCalculator_module.optionBtn} ${brownoutFreq==='rare'?SolarSizingCalculator_module.optionBtnActive:''}`,children:"Rare (Urban)"}),/*#__PURE__*/(0,jsx_runtime.jsx)("button",{type:"button",onClick:()=>setBrownoutFreq('occasional'),className:`${SolarSizingCalculator_module.optionBtn} ${brownoutFreq==='occasional'?SolarSizingCalculator_module.optionBtnActive:''}`,children:"Occasional"}),/*#__PURE__*/(0,jsx_runtime.jsx)("button",{type:"button",onClick:()=>setBrownoutFreq('frequent'),className:`${SolarSizingCalculator_module.optionBtn} ${brownoutFreq==='frequent'?SolarSizingCalculator_module.optionBtnActive:''}`,children:"Frequent (EC)"})]})]})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.results,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.recTypeBox,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.recLabel,children:"Recommended Architecture"}),/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.recValue,children:result.setupType})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricsGrid,children:[/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricCard,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.metricTitle,children:"Solar Panel Array"}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricNumber,children:[result.recommendedKwp," kWp"]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricSub,children:["~",Math.round(result.recommendedKwp*1000/620)," \xD7 620W panels"]})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricCard,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.metricTitle,children:"LiFePO4 Battery"}),/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.metricNumber,children:result.recommendedBatteryKwh>0?`${result.recommendedBatteryKwh} kWh`:'None (0 kWh)'}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricSub,children:["Night load: ~",result.nighttimeKwh," kWh/night"]})]})]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.costCard,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("div",{className:SolarSizingCalculator_module.metricTitle,children:"Estimated 2026 PH Turnkey Cost"}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricNumber,children:[formatPeso(result.costLow)," \u2013 ",formatPeso(result.costHigh)]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.metricSub,children:["Est. monthly savings: ~",formatPeso(result.estMonthlySavings),"/mo \u2022 Simple payback: ~",result.paybackYears," yrs"]})]}),result.isLowBill&&/*#__PURE__*/(0,jsx_runtime.jsxs)("div",{className:SolarSizingCalculator_module.notice,children:[/*#__PURE__*/(0,jsx_runtime.jsx)("strong",{children:"Note for bills under \u20B14,000/mo:"})," Payback takes longer unless your usage grows (e.g., adding aircons) or brownout protection is your primary goal."]}),/*#__PURE__*/(0,jsx_runtime.jsxs)("p",{className:SolarSizingCalculator_module.footnote,children:["Based on ~",result.monthlyKwh," kWh/month (",result.dailyKwh," kWh/day) and 3.8 peak sun hours/day after real-world losses. Excludes LGU/Net Metering processing fees."]})]})]})]});}
;// ./docs/01-start-here/03-sizing-your-system.mdx


const frontMatter = {
	sidebar_position: 1,
	title: 'Sizing Your Solar System',
	comments_enabled: true
};
const contentTitle = 'Sizing Your Solar System';

const assets = {

};




const toc = [{
  "value": "Interactive Solar Sizing Calculator",
  "id": "interactive-solar-sizing-calculator",
  "level": 2
}, {
  "value": "How the Sizing Math Works",
  "id": "how-the-sizing-math-works",
  "level": 2
}, {
  "value": "1. Start with kWh, Not Just Pesos",
  "id": "1-start-with-kwh-not-just-pesos",
  "level": 3
}, {
  "value": "2. Solar Array Size (<code>kWp</code>)",
  "id": "2-solar-array-size-kwp",
  "level": 3
}, {
  "value": "3. Battery Size (<code>kWh</code> Usable)",
  "id": "3-battery-size-kwh-usable",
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
    ul: "ul",
    ...(0,lib/* useMDXComponents */.R)(),
    ...props.components
  };
  return (0,jsx_runtime.jsxs)(jsx_runtime.Fragment, {
    children: [(0,jsx_runtime.jsx)(_components.header, {
      children: (0,jsx_runtime.jsx)(_components.h1, {
        id: "sizing-your-solar-system",
        children: "Sizing Your Solar System"
      })
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Before requesting quotes from installers, calculate your actual ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "kWh demand"
      }), " and understand when you use electricity. Two houses with the same ₱12,000 monthly bill may need completely different setups depending on daytime vs. nighttime aircon use."]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "interactive-solar-sizing-calculator",
      children: "Interactive Solar Sizing Calculator"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Adjust the sliders below using the ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "total kWh"
      }), " and ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "₱/kWh rate"
      }), " from your latest electric bill:"]
    }), "\n", (0,jsx_runtime.jsx)(SolarSizingCalculator, {}), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "how-the-sizing-math-works",
      children: "How the Sizing Math Works"
    }), "\n", (0,jsx_runtime.jsx)(_components.h3, {
      id: "1-start-with-kwh-not-just-pesos",
      children: "1. Start with kWh, Not Just Pesos"
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Utility rates vary from ₱11/kWh to ₱18/kWh across the Philippines. Divide your monthly bill by your effective ₱/kWh rate (or read the ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "Total kWh"
      }), " line directly on your bill):"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Example:"
        }), " ", (0,jsx_runtime.jsx)(_components.code, {
          children: "750 kWh / month"
        }), " ÷ ", (0,jsx_runtime.jsx)(_components.code, {
          children: "30 days"
        }), " = ", (0,jsx_runtime.jsx)(_components.strong, {
          children: (0,jsx_runtime.jsx)(_components.code, {
            children: "25 kWh / day"
          })
        }), " average consumption."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.h3, {
      id: "2-solar-array-size-kwp",
      children: ["2. Solar Array Size (", (0,jsx_runtime.jsx)(_components.code, {
        children: "kWp"
      }), ")"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["In the Philippines, each ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "1 kWp"
      }), " of properly oriented, unshaded solar panels generates roughly ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "3.5 to 4.2 kWh/day"
      }), " on average across sunny and cloudy months (~3.8 kWh/day is a safe planning baseline)."]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: ["To cover ", (0,jsx_runtime.jsx)(_components.code, {
          children: "25 kWh / day"
        }), ": ", (0,jsx_runtime.jsx)(_components.code, {
          children: "25 ÷ 3.8"
        }), " ≈ ", (0,jsx_runtime.jsx)(_components.strong, {
          children: (0,jsx_runtime.jsx)(_components.code, {
            children: "6.6 kWp"
          })
        }), " → typically rounded up to an ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "8 kWp"
        }), " array (e.g., 13–14 × 620W panels) to account for summer heat derating and rainy days."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.h3, {
      id: "3-battery-size-kwh-usable",
      children: ["3. Battery Size (", (0,jsx_runtime.jsx)(_components.code, {
        children: "kWh"
      }), " Usable)"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.p, {
      children: ["Only size a battery for your ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "nighttime loads (4:00 PM – 8:00 AM)"
      }), " plus your desired brownout reserve, using ", (0,jsx_runtime.jsx)(_components.strong, {
        children: "80% Depth of Discharge (DoD)"
      }), " for LiFePO4:"]
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "1× 1.5 HP Inverter AC overnight (8–10 hrs):"
        }), " ~7–9 kWh → ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "1× 16 kWh (51.2V 314Ah) battery"
        }), " (12.8 kWh usable) covers the night with room for a fridge, fans, and router."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "2× 1.5 HP Inverter ACs overnight:"
        }), " ~14–18 kWh → ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "2× 16 kWh batteries (32 kWh)"
        }), " are needed to avoid switching back to the grid around 2:00 AM."]
      }), "\n"]
    }), "\n", (0,jsx_runtime.jsx)(_components.h2, {
      id: "common-beginner-mistakes-to-avoid",
      children: "Common Beginner Mistakes to Avoid"
    }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
      children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Sizing panels for your current bill, then adding 2 aircons later:"
        }), " Always mention planned appliances (new ACs, water heaters, or an EV) so your inverter has headroom for expansion."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Ignoring roof space limits:"
        }), " A modern 620W panel measures roughly ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "2.38 m × 1.13 m (~2.7 m²)"
        }), ". An 8 kWp array (13 panels) needs at least ", (0,jsx_runtime.jsx)(_components.strong, {
          children: "35–40 m²"
        }), " of unshaded, South/East/West-facing roof space."]
      }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
        children: [(0,jsx_runtime.jsx)(_components.strong, {
          children: "Confusing kW, kWp, and kWh:"
        }), "\n", (0,jsx_runtime.jsxs)(_components.ul, {
          children: ["\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "kW"
            }), " = instantaneous power (how fast appliances draw electricity)"]
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "kWp"
            }), " = maximum rated panel capacity under lab test conditions"]
          }), "\n", (0,jsx_runtime.jsxs)(_components.li, {
            children: [(0,jsx_runtime.jsx)(_components.strong, {
              children: "kWh"
            }), " = energy consumed or generated over time (what your meter bills you for)"]
          }), "\n"]
        }), "\n"]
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