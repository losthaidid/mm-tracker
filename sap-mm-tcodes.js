/* Classic SAP GUI transaction codes for the steps modeled in the MM scenario library. */
(function (root) {
  'use strict';

  // Each item in a route corresponds to a walkthrough step. A space separates codes
  // relevant to the same step. Reuse routes across scenarios with the same step order.
  const routes = new Map();
  function route(ids, ...steps) {
    const codes = steps.map(step => (step ? step.split(' ') : []));
    for (const id of ids.split(' ')) routes.set(id, codes);
  }

  route('master-data-flow', 'MM01 MM02', 'XK01 XK02 BP', 'ME11 ME12');
  route('planning-flow', 'MD04', 'MD02', 'ME53N ME54N');
  route('quota-flow', 'ME51N', 'MEQ3', 'ME03 ME33K ME33L ME13', 'ME21N');
  route('rfq-flow', 'ME41', 'ME47', 'ME49', 'ME21N');
  route('quantity-contract value-contract', 'ME31K', 'ME21N', 'MIGO', 'MIRO');
  route('scheduling-agreement', 'ME31L', 'ME38', 'MIGO', 'MIRO');
  route('pr-release', 'ME51N', 'ME54N', 'ME21N');
  route('standard-po', 'ME21N', 'OBYC', 'MIGO', 'MIRO');
  route('account-assigned-po', 'ME21N', 'OME9 OBYC', 'MIGO', 'MIRO');
  route('nonvaluated-gr-flow asset-po', 'ME21N', 'MIGO', 'MIRO');
  route('limits-po', 'ME21N', 'ME23N', 'MIRO');
  route('return-po-flow', 'ME21N', 'MIGO', 'MIRO');
  route('supplier-return-flow', 'MIGO', 'MIGO', 'MIRO', 'ME23N MIR4');
  route('sto-flow', 'ME21N', 'MIGO', 'MIGO');
  route('sto-delivery-flow', 'ME21N', 'VL10B', 'VL02N', 'MIGO');
  route('intercompany-po', 'ME21N', 'VL10B', 'VL02N', 'MIGO', 'VF01', 'MIRO');
  route('intercompany-return', 'ME21N', 'VL10B', 'MIGO', 'VL02N', 'VF01', 'MIRO');
  route('service-po', 'ME21N', 'ML81N', 'ML81N', 'MIRO');
  route('subcontracting-flow', 'ME21N', 'MIGO', 'MIGO', 'MIRO');
  route('consignment-flow', 'ME21N', 'MIGO', 'MIGO', 'MRKO');
  route('third-party-flow', 'VA01', 'ME21N', 'MIGO', 'MIRO', 'VF01');
  route('pid-gain pid-match', 'MI01', 'MI04', 'MI07');
  route('pid-loss', 'MI01', 'MI04', 'MI11', 'MI07');
  route('cycle-counting', 'MM02', 'MICN', 'MI04 MI20');
  route('invoice-match-flow', 'ME23N', 'MIGO', 'MIRO', 'F-53 F110');
  route('invoice-block', 'ME23N MIGO', 'MIRO', 'MRBR');
  route('subsequent-debit subsequent-credit', 'MIR4', 'MIRO');
  route('credit-memo-flow', 'MIGO', 'MIRO', 'ME23N MIR4');
  route('valuation-setup-flow', 'OMWC MM01 MM02', 'ME21N', 'OBYC', 'MIGO', 'MIRO');
  route('batch-determination-flow', 'MBC3', 'MIGO', 'MIGO');
  route('project-stock-flow', 'MD04', 'ME21N', 'MIGO', 'MIGO');
  route('sales-order-stock-flow', 'VA03 MD04', 'ME21N', 'MIGO', 'VL02N');
  route('returnable-packaging', 'MIGO', 'MIGO', 'MIGO');
  route('quality-flow', 'ME21N', 'MIGO', 'QA11', 'QA11', 'MIRO');

  route(
    'po-stock po-nonstock po-nonvaluated po-fixed-asset matched-invoice supplier-return returns-po invoice-variance freight-clearing freight-accrual customs-billing customs-accrual delivery-accrual allocated-freight',
    'MIGO',
    'MIRO'
  );
  route('po-use sales-account-default project-account-default', 'ME21N OME9 OBYC', 'MIGO');
  route(
    'po-gr-blocked po-origin-acceptance plant-two storage-two sto-without-delivery',
    'MIGO',
    'MIGO'
  );
  route('sto-with-delivery', 'VL02N', 'MIGO');
  route('sto-intercompany', 'VL02N', 'MIGO', 'VF01', 'MIRO');
  route('third-party', 'MIGO', 'MIRO', 'VF01');
  // Lean service entry and approval use release-specific apps or workflows.
  route('lean-service', '', '', 'MIRO');
  route('invoice-first', 'MIRO', 'MIGO');
  route(
    'invoice-only small-difference exchange-difference exchange-rounding unplanned-delivery-costs',
    'MIRO'
  );
  route('invoice-reduction', 'MIRO');
  route('invoice-retroactive', 'MRNB');
  route('cancel-invoice', 'MR8M');
  route('grir-maintenance', 'MR11', 'MR11');
  route('supplier-payment', 'F-53 F110');
  route('consignment-settlement pipeline-settlement', 'MRKO');
  route(
    'adjustment-in adjustment-out adjustment-in-qi adjustment-out-qi adjustment-in-blocked adjustment-out-blocked',
    'MI07'
  );
  route(
    'sales-issue sales-with-object customer-return-pending customer-return-653 customer-return-655 customer-return-657',
    'VL02N'
  );
  route('reverse-602 reverse-642 reverse-644', 'VL09');
  route('production-settlement', 'KO88');
  route('closing-stock revalue-consumption actual-activity', 'CKMLCP');
  route('material-wip activity-wip', 'CKMLCP', 'CKMLCP');
  route('alternative-valuation alternative-consumption alternative-exchange', 'CKMLCPAVR');
  route('value-adjustment', 'MR21');
  route(
    'po-price-difference without-po production-gr production-no-order free-gr opening purchase-reporting cost-center fixed-asset production-issue project-issue scrap sampling sampling-assigned issue-price-difference plant-one storage-one material-transfer material-variance transfer-external-value quality-release blocked-release cancel-po-gr blocked-return cancel-accepted-gr reverse-cost-center provide-components subcontract-receipt subcontract-freight consignment-receipt consignment-own consignment-variance pipeline-issue without-po-qi opening-qi scrap-qi without-po-blocked opening-blocked scrap-blocked by-product sales-order-consumption network move-quality move-blocked blocked-to-quality subcontract-adjustment rebate-accrual late-rebate',
    'MIGO'
  );

  const additional = {
    MD02: 'Run single-item, multilevel planning',
    MD04: 'Display stock and requirements',
    MEQ3: 'Display quota arrangement',
    ME03: 'Display source list',
    OME9: 'Maintain account assignment categories',
    VL10B: 'Create deliveries for purchase orders due for shipping',
    VL02N: 'Change outbound delivery and post goods movement',
    VL09: 'Reverse a delivery goods movement',
    VF01: 'Create billing document',
    MRKO: 'Settle consignment or pipeline liabilities',
    VA01: 'Create sales order',
    VA03: 'Display sales order',
    MI01: 'Create physical inventory document',
    MI04: 'Enter physical inventory count',
    MI07: 'Process and post physical inventory differences',
    MI11: 'Initiate a physical inventory recount',
    MI20: 'List physical inventory differences',
    MICN: 'Generate cycle-counting documents by batch input',
    MR21: 'Change material price',
    MRNB: 'Revalue purchasing items for retroactive price changes',
    OMWC: 'Configure split valuation',
    MBC3: 'Display a batch search strategy for inventory management',
    QA11: 'Record a usage decision and stock posting for an inspection lot',
    'F-53': 'Post outgoing payment manually',
    F110: 'Run automatic payments',
    FB03: 'Display FI accounting document',
    KO88: 'Settle an order individually',
    CKMLCP: 'Run actual costing',
    CKMLCPAVR: 'Run alternative valuation in supported Material Ledger releases',
  };

  const names = new Map((root.WorkHubSapTcodeData?.rows || []).map(row => [row.code, row.title]));
  for (const [code, name] of Object.entries(additional)) names.set(code, name);
  // Edition notes belong only to codes that differ in this catalog.
  names.set('XK01', 'Create supplier centrally (ECC)');
  names.set('XK02', 'Change supplier centrally (ECC)');
  names.set('BP', 'Maintain supplier as a business partner (S/4HANA)');

  function steps(scenario) {
    const codes = routes.get(scenario.id);
    if (!codes && !/^reverse-/.test(scenario.id)) return scenario.demo.postings;
    return scenario.demo.postings.map((step, index) => {
      const tcodes = codes ? codes[index] : ['MIGO'];
      return tcodes?.length ? { ...step, tcodes } : step;
    });
  }

  root.WorkHubSapMmTcodes = { steps, label: code => names.get(code) || '' };
})(typeof window === 'undefined' ? globalThis : window);
