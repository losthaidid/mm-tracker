/* End-to-end SAP MM walkthroughs and the existing posting scenarios in one process library. */
(function (root) {
  'use strict';

  const posting = root.WorkHubSapTransactionScenarios;
  const { line, pair, example } = root.WorkHubSapTermsData;
  const help = {
    purchasing: [
      'SAP Help · Purchasing (MM-PUR)',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/257eb65334e6b54ce10000000a174cb4.html',
    ],
    sources: [
      'SAP Learning · Source determination',
      'https://learning.sap.com/courses/sourcing-in-sap-s4hana/outlining-source-determination',
    ],
    master: [
      'SAP Learning · Product master data',
      'https://learning.sap.com/courses/describing-master-data-for-sourcing-and-procurement/maintaining-product-master-data_d2afaa5c-c344-4d00-851f-f117ad075d77',
    ],
    schedules: [
      'SAP Help · Scheduling agreements',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/217fb65334e6b54ce10000000a174cb4.html',
    ],
    valuation: [
      'SAP Learning · Goods movement and FI documents',
      'https://learning.sap.com/courses/business-processes-in-sap-s-4hana-sourcing-and-procurement/analyzing-material-valuation',
    ],
    stock: [
      'SAP Help · Stock transport procedures',
      'https://help.sap.com/docs/SAP_ERP/96bf9ad642cf4b26a29595e3d573fb8c/5213b953495bb44ce10000000a174cb4.html',
    ],
    billing: [
      'SAP Help · Stock transport with delivery and billing',
      'https://help.sap.com/docs/SAP_ERP/00b86df2555f4c83b47b97a5c1223904/307ec1536ca9b54ce10000000a174cb4.html',
    ],
    returns: [
      'SAP Help · Cross-company returns STO',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/91b21005dded4984bcccf4a69ae1300c/b760bd534f22b44ce10000000a174cb4.html',
    ],
    services: [
      'SAP Help · External Services Management',
      'https://help.sap.com/docs/SAP_ERP/b704a8db767040a08100adc846218964/1403b953495bb44ce10000000a174cb4.html',
    ],
    differences: [
      'SAP Help · Physical inventory analysis',
      'https://help.sap.com/docs/SAP_ERP/96bf9ad642cf4b26a29595e3d573fb8c/3061bd534f22b44ce10000000a174cb4.html',
    ],
    invoice: [
      'SAP Learning · Purchasing and FI integration',
      'https://learning.sap.com/courses/configuring-additional-settings-in-financial-accounting-in-sap-s-4hana/understanding-purchasing-mm-integration',
    ],
    subsequent: [
      'SAP Help · Subsequent debit and credit',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/ed84b70c199d4470ae2e5ccb93b2e45b/e170b6531de6b64ce10000000a174cb4.html',
    ],
    blocked: [
      'SAP Help · Blocking invoices',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/af9ef57f504840d2b81be8667206d485/7870b6531de6b64ce10000000a174cb4.html',
    ],
    batch: [
      'SAP Help · Batch determination in SAP ERP',
      'https://help.sap.com/docs/SAP_ERP/3db8848948314edeabbea684714e1055/0dfeb753128eb44ce10000000a174cb4.html',
    ],
    special: [
      'SAP Help · Special stocks',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/91b21005dded4984bcccf4a69ae1300c/a361bd534f22b44ce10000000a174cb4.html',
    ],
  };
  const groupLabels = {
    master: 'Master data and planning',
    sourcing: 'Source determination and agreements',
    purchasing: 'Purchase orders and approvals',
    logistics: 'Stock transport and special procurement',
    physical: 'Physical inventory (PID)',
    ...posting.groups,
  };
  const post = (title, effect, outcome) => ({ title, effect, outcome });
  const inherited = id => posting.byId.get(id).demo.postings;
  const po = (title, effect) => post(title, effect, 'Purchase order');
  const doc = (document, title, effect) => post(title, effect, document);
  const journal = (document, company, row) => ({ ...row, document, company });
  const thirdPartyBill = journal(
    'Customer billing document',
    '',
    pair(
      'Post customer billing',
      'In this example the customer is invoiced RM140. The SD billing document creates the customer receivable and sales revenue.',
      ['Customer reconciliation', ''],
      ['Sales revenue', ''],
      140
    )
  );
  const invoice = (amount, label = 'Post supplier invoice') =>
    journal(
      'Supplier invoice',
      '',
      pair(
        label,
        'Clear the matching GR/IR amount and record what the company owes the supplier.',
        ['GR/IR clearing', 'WRX'],
        ['Supplier reconciliation', ''],
        amount
      )
    );
  const path = (title, effect, id, account) => ({ title, effect, lookup: { code: id, account } });
  const flows = [];
  function add(group, id, label, movements, setup, steps, sources = ['purchasing']) {
    const codes = [
      ...new Set(
        steps
          .flatMap(step =>
            step.lookup
              ? [step.lookup.code]
              : [...(step.debit || []), ...(step.credit || [])].map(row => row.code)
          )
          .filter(Boolean)
      ),
    ];
    flows.push({
      id,
      group,
      label,
      movements,
      demo: example(setup, ...steps),
      sources: sources.map(key => help[key]),
      editions: [],
      guides: codes.length ? ['automatic-postings'] : [],
      codes,
      process: true,
    });
  }
  add(
    'master',
    'master-data-flow',
    'Material and supplier master data',
    [],
    'Prepare a stock material for external procurement. Master data maintenance prepares purchasing and valuation without posting stock.',
    [
      doc(
        'Material master',
        'Maintain material views',
        'Maintain the base unit, purchasing group, MRP data, valuation class and price control for the relevant organizational levels.'
      ),
      doc(
        'Supplier master or business partner',
        'Extend the supplier',
        'Maintain purchasing and company code data. Use XK01 or XK02 in ECC, or BP in S/4HANA.'
      ),
      doc(
        'Purchasing info record',
        'Maintain the material–supplier relationship',
        'Store purchasing conditions, planned delivery time and ordering information.'
      ),
    ],
    ['master', 'sources']
  );
  add(
    'master',
    'planning-flow',
    'MRP to purchase requisition',
    [],
    'Demand exceeds available stock. The material is planned for external procurement.',
    [
      doc(
        'Stock/requirements list',
        'Identify a shortage',
        'MRP considers requirements, stocks, and planned receipts against the planning settings.'
      ),
      doc(
        'Procurement proposal',
        'Run materials planning',
        'The planning settings determine whether a purchase requisition or a planned order is created.'
      ),
      doc(
        'Purchase requisition',
        'Review and release the requirement',
        'Confirm quantity, date, plant and the source of supply before conversion.'
      ),
    ]
  );
  add(
    'sourcing',
    'quota-flow',
    'Quota arrangement and source determination',
    [],
    'A requisition requires a supplier. Availability depends on the plant, delivery date and source master data.',
    [
      doc(
        'Purchase requisition',
        'Start with a requirement',
        'Provide the material, plant, quantity and delivery date.'
      ),
      doc(
        'Quota arrangement',
        'Check the quota arrangement first',
        'A valid arrangement identifies eligible sources and rates them against their quota and allocated quantities.'
      ),
      doc(
        'Source list, agreement or info record',
        'Evaluate eligible sources',
        'Check validity, fixed and blocked entries, agreements and info records according to the applicable determination settings.'
      ),
      po(
        'Convert the assigned requisition',
        'Verify the selected supplier and commercial terms before issuing the PO.'
      ),
    ],
    ['sources']
  );
  add(
    'sourcing',
    'rfq-flow',
    'RFQ and supplier quotation comparison',
    [],
    'Invite several suppliers to quote for a material or service.',
    [
      doc(
        'Request for quotation',
        'Create and send RFQs',
        'Send the same requirement and deadline to each invited supplier.'
      ),
      doc(
        'Supplier quotations',
        'Record supplier offers',
        'Maintain quote prices, terms, lead times and validity.'
      ),
      doc(
        'Quotation comparison',
        'Compare and select',
        'Review total price and commercial terms, then make the sourcing decision.'
      ),
      po(
        'Create the purchase order',
        'Reference the selected quotation. The purchase order records the commitment.'
      ),
    ]
  );
  for (const [id, name, detail] of [
    ['quantity-contract', 'Quantity contract', 'Agree a target quantity and validity period.'],
    ['value-contract', 'Value contract', 'Agree a target value and validity period.'],
  ])
    add(
      'sourcing',
      id,
      name,
      [],
      'Set up an outline agreement for recurring purchases.',
      [
        doc('Purchase contract', 'Create the agreement', detail),
        po('Create a release order', 'Reference the contract and check the remaining target.'),
        ...inherited('po-stock'),
      ],
      ['purchasing', 'valuation']
    );
  add(
    'sourcing',
    'scheduling-agreement',
    'Scheduling agreement and delivery schedules',
    ['101'],
    'A supplier delivers 10 units under an existing agreement at RM10 each.',
    [
      doc(
        'Scheduling agreement',
        'Create the agreement',
        'Maintain a supplier, purchasing terms, material and validity period.'
      ),
      doc(
        'Delivery schedule',
        'Add or generate schedule lines',
        'Specify the quantities and delivery dates. Transmit releases when the agreement uses release documentation.'
      ),
      journal('Material document · agreement history', '', {
        ...inherited('po-stock')[0],
        title: 'Receive against the scheduling agreement · 101',
      }),
      invoice(100),
    ],
    ['schedules', 'valuation', 'invoice']
  );
  add(
    'purchasing',
    'pr-release',
    'Purchase requisition, approval and PO',
    [],
    'Request a material and release the request according to the applicable approval strategy.',
    [
      doc(
        'Purchase requisition',
        'Create the requisition',
        'Record what the business needs, where it is needed and when.'
      ),
      doc(
        'Release or workflow status',
        'Approve the requisition',
        'Release conditions determine which approvals are needed.'
      ),
      po(
        'Convert to a purchase order',
        'Select the source and create the PO. Check whether the PO itself also requires release.'
      ),
    ]
  );
  add(
    'purchasing',
    'standard-po',
    'Standard stock PO → GR → MIRO',
    ['101'],
    'Buy 10 valuated units at RM10 each. The PO, receipt and invoice match. Taxes are omitted.',
    [
      po(
        'Create a standard stock PO',
        'A stock item uses material valuation data. The PO defines the purchasing commitment.'
      ),
      path(
        'Follow the stock posting rule',
        'The 101 movement and valuation data lead to the applicable BSX stock account and WRX clearing account when the goods receipt posts.',
        'BSX',
        'Inventory'
      ),
      journal('Material document · PO history', '', inherited('po-stock')[0]),
      invoice(100),
    ],
    ['purchasing', 'valuation', 'invoice']
  );
  add(
    'purchasing',
    'account-assigned-po',
    'Cost center PO → valuated GR → MIRO',
    ['101'],
    'Purchase RM100 of maintenance supplies for direct consumption. Assume GBB/VBR proposes the expense G/L for this configuration.',
    [
      po(
        'Create the PO with account assignment K',
        'Enter a cost center and verify the expense G/L in the PO account assignment.'
      ),
      ...inherited('po-use'),
      invoice(100),
    ],
    ['purchasing', 'invoice']
  );
  add(
    'purchasing',
    'nonvaluated-gr-flow',
    'Cost center PO with non-valuated GR',
    ['101'],
    'The PO requires a receipt but flags it as non-valuated. The RM100 cost is recognized when the invoice posts.',
    [
      po(
        'Create the account-assigned PO',
        'Enter the cost center and G/L and select non-valuated goods receipt for this example.'
      ),
      doc(
        'Material document · PO history',
        'Post non-valuated goods receipt · 101',
        'Record received quantity. The receipt does not post an FI accounting document in this example.'
      ),
      journal(
        'Supplier invoice',
        '',
        pair(
          'Post the supplier invoice',
          'Charge the PO expense account and recognize the supplier liability.',
          ['Consumption / cost account', ''],
          ['Supplier reconciliation', ''],
          100
        )
      ),
    ],
    ['purchasing', 'valuation', 'invoice']
  );
  add(
    'purchasing',
    'asset-po',
    'Fixed-asset purchase order',
    ['101'],
    'Procure an asset with category A, an asset number and a valuated goods receipt. Asset configuration determines the acquisition account.',
    [
      po('Create the asset PO', 'Assign the asset and subnumber at item level.'),
      ...inherited('po-fixed-asset'),
    ],
    ['purchasing', 'invoice']
  );
  add(
    'purchasing',
    'limits-po',
    'Blanket or limit PO and invoice',
    [],
    'Use an account-assigned limit item with invoice receipt and no goods receipt for this example.',
    [
      po(
        'Create the limit purchase order',
        'Set the validity period and overall limit. Confirm how costs will be assigned.'
      ),
      doc(
        'Invoice verification checks',
        'Check value and validity',
        'Review the invoice date, amount, remaining limit and account assignment.'
      ),
      ...inherited('invoice-only'),
    ],
    ['purchasing', 'invoice']
  );
  add(
    'purchasing',
    'return-po-flow',
    'Returns PO → goods issue → credit memo',
    ['161'],
    'Return RM100 of valuated own stock and receive a matching supplier credit memo.',
    [
      po(
        'Create a returns PO',
        'Mark the PO item as a return and enter the quantity to be sent back.'
      ),
      ...inherited('returns-po'),
    ],
    ['purchasing', 'valuation', 'invoice']
  );
  add(
    'purchasing',
    'supplier-return-flow',
    'Return delivery against an original receipt',
    ['122', '123'],
    'A supplier delivery has already been received. Use the original material document as the return reference.',
    [
      doc(
        'Original receipt',
        'Find the original goods receipt',
        'Confirm which goods and quantities will be returned.'
      ),
      ...inherited('supplier-return'),
      doc(
        'PO history',
        'Review the supplier settlement',
        'Check whether credit is due and reconcile the PO history with the invoice or credit memo.'
      ),
    ],
    ['purchasing', 'valuation', 'invoice']
  );
  for (const [id, label, base, moves] of [
    ['sto-flow', 'Intra-company STO without delivery', 'sto-without-delivery', ['351', '101']],
    [
      'sto-delivery-flow',
      'Intra-company STO with shipping delivery',
      'sto-with-delivery',
      ['641', '101'],
    ],
  ])
    add(
      'logistics',
      id,
      label,
      moves,
      'Move valuated stock between plants in one company code. This example uses a two-step transfer.',
      [
        po(
          'Create the stock transport order',
          'Enter the supplying plant, receiving plant, material and quantity.'
        ),
        ...(id === 'sto-delivery-flow'
          ? [
              doc(
                'Outbound delivery',
                'Prepare shipping',
                'Create the outbound delivery and prepare the goods for issue.'
              ),
            ]
          : []),
        ...inherited(base),
      ],
      ['stock']
    );
  add(
    'logistics',
    'intercompany-po',
    'Intercompany PO or cross-company STO',
    ['643', '101'],
    'Two company codes trade 10 units at RM10 each. In this example the issue and internal selling price both total RM100. Taxes and price differences are omitted.',
    [
      po(
        'Create the intercompany purchase order',
        'The receiving company buys from the supplying company. Review intercompany conditions and partner setup.'
      ),
      doc(
        'Outbound delivery',
        'Prepare the issuing company’s delivery',
        'Reference the intercompany PO and pick the stock.'
      ),
      journal('Material document', 'Supplying company', inherited('sto-intercompany')[0]),
      journal('Material document', 'Receiving company', inherited('sto-intercompany')[1]),
      journal(
        'Intercompany billing document',
        'Supplying company',
        pair(
          'Post internal billing',
          'Record the internal amount due from the receiving company and internal sales revenue.',
          ['Intercompany customer receivable', ''],
          ['Intercompany revenue', ''],
          100
        )
      ),
      journal('Supplier invoice', 'Receiving company', inherited('sto-intercompany').at(-1)),
    ],
    ['stock', 'billing']
  );
  add(
    'logistics',
    'intercompany-return',
    'Intercompany return PO or returns STO',
    ['161', '673'],
    'Example of the two-step cross-company returns STO in a configured shipping and intercompany billing setup. Both original cost and internal transfer price are RM100.',
    [
      po(
        'Create the returns STO',
        'Keep the plant roles from the original order and mark the item for return.'
      ),
      doc(
        'Returns delivery',
        'Prepare the returns delivery',
        'Use the cross-company returns delivery configured for this route.'
      ),
      journal(
        'Material document',
        'Original receiving company',
        pair(
          'Post negative goods receipt · 161',
          'Remove the stock being returned and reverse the receiving-side GR/IR value for this example.',
          ['GR/IR clearing', 'WRX'],
          ['Inventory', 'BSX'],
          100
        )
      ),
      journal(
        'Material document',
        'Original supplying company',
        pair(
          'Post return through shipping · 673',
          'Receive the stock back and reverse the original stock cost in this simplified reversal example.',
          ['Inventory', 'BSX'],
          ['Cost of goods sold', ''],
          100
        )
      ),
      journal(
        'Internal credit memo',
        'Original supplying company',
        pair(
          'Post the internal credit memo',
          'Reverse the internal revenue and reduce the internal receivable.',
          ['Intercompany revenue', ''],
          ['Intercompany customer receivable', ''],
          100
        )
      ),
      journal(
        'Supplier credit memo',
        'Original receiving company',
        pair(
          'Record the incoming credit memo',
          'Reduce the intercompany supplier balance and clear GR/IR.',
          ['Supplier reconciliation', ''],
          ['GR/IR clearing', 'WRX'],
          100
        )
      ),
    ],
    ['returns', 'billing']
  );
  add(
    'logistics',
    'service-po',
    'Classic service PO → service entry → MIRO',
    [],
    'Procure RM100 of external maintenance. This example uses valuated acceptance and a matching invoice.',
    [
      po('Create the service PO', 'Maintain the service specifications and cost assignment.'),
      doc(
        'Service entry sheet',
        'Enter work performed',
        'Record completed service lines and quantities against the PO.'
      ),
      journal(
        'Accepted service entry · receipt document',
        '',
        pair(
          'Accept the services',
          'The valuated service receipt charges the PO’s assigned G/L and credits GR/IR.',
          ['Service expense', ''],
          ['GR/IR clearing', 'WRX'],
          100
        )
      ),
      invoice(100),
    ],
    ['services', 'invoice']
  );
  add(
    'logistics',
    'subcontracting-flow',
    'Subcontracting PO with component supply',
    ['541', '101', '543'],
    'Provide company-owned components worth RM120 to an outside vendor. Pay an RM80 processing fee.',
    [
      po('Create a subcontracting PO', 'Maintain the finished item and its component list.'),
      ...inherited('provide-components'),
      ...inherited('subcontract-receipt'),
      invoice(80),
    ],
    ['purchasing', 'valuation', 'invoice']
  );
  add(
    'logistics',
    'consignment-flow',
    'Vendor consignment receipt, takeover and settlement',
    ['101 K', '411 K'],
    'The supplier retains ownership after receipt. The company takes over RM100 of stock before settlement.',
    [
      po(
        'Create a consignment PO',
        'Use the consignment item category and maintain the relevant purchasing info record.'
      ),
      ...inherited('consignment-receipt'),
      ...inherited('consignment-own'),
      ...inherited('consignment-settlement'),
    ],
    ['purchasing', 'valuation', 'invoice']
  );
  add(
    'logistics',
    'third-party-flow',
    'Third-party procurement and direct delivery',
    ['101'],
    'A vendor ships directly to a customer. Assume the order uses a statistical receipt, a RM100 supplier invoice and RM140 customer billing, with tax omitted.',
    [
      doc(
        'Sales order · purchase requisition',
        'Enter the third-party requirement',
        'The sales order item supplies the external procurement requirement.'
      ),
      po(
        'Create the third-party PO',
        'Reference the requirement and confirm the customer delivery address.'
      ),
      ...inherited('third-party').slice(0, -1),
      thirdPartyBill,
    ],
    ['purchasing', 'invoice']
  );
  for (const [id, title, movement, book, counted, amount, sign] of [
    ['pid-gain', 'PID with stock gain', '701', 20, 22, 20, 1],
    ['pid-loss', 'PID with stock loss and recount', '702', 20, 18, 20, -1],
    ['pid-match', 'PID with no stock difference', '', 20, 20, 0, 0],
  ]) {
    const inventory = ['Inventory', 'BSX'];
    const difference = ['Inventory differences', 'GBB/INV'];
    add(
      'physical',
      id,
      title,
      movement ? [movement] : [],
      'Count valuated unrestricted-use stock at RM10 per unit. The book quantity is 20 units.',
      [
        doc(
          'Physical inventory document',
          'Create PID · MI01',
          'Select the plant, storage location and material. Plan the count and decide whether to freeze the book balance.'
        ),
        doc(
          'Count recorded on the PID',
          'Enter count · MI04',
          `Book stock ${book} units. Counted stock ${counted} units. Difference ${counted - book} units.`
        ),
        ...(sign < 0
          ? [
              doc(
                'New physical inventory document',
                'Initiate recount · MI11',
                'A second count confirms 18 units. Use the recount document for the affected item.'
              ),
            ]
          : []),
        movement
          ? journal(
              'Material document · physical inventory difference',
              '',
              pair(
                'Post differences · MI07 · ' + movement,
                'Adjust book stock to the confirmed count. The stock side uses BSX and the offset uses GBB/INV for the example configuration.',
                sign > 0 ? inventory : difference,
                sign > 0 ? difference : inventory,
                amount
              )
            )
          : doc(
              'Physical inventory document completed',
              'Close the count',
              'Book quantity and counted quantity agree. No inventory value needs adjustment.'
            ),
      ],
      ['differences']
    );
  }
  add(
    'physical',
    'cycle-counting',
    'Cycle counting and inventory differences',
    [],
    'Schedule counts across the year for materials assigned a cycle-counting interval.',
    [
      doc(
        'Count schedule',
        'Maintain cycle-counting indicators',
        'Assign the applicable interval to the material and determine which items are due to be counted.'
      ),
      doc(
        'Physical inventory documents',
        'Create documents for due items',
        'Perform the physical count in the selected plant and storage location.'
      ),
      doc(
        'Count and difference list',
        'Enter and review counts',
        'Investigate discrepancies. Post differences using the appropriate gain or loss scenario.'
      ),
    ],
    ['differences']
  );
  add(
    'invoice',
    'invoice-match-flow',
    'MIRO three-way match and payment',
    ['101'],
    'The PO, goods receipt and supplier invoice all agree. Payment is a separate FI step.',
    [
      po(
        'Review the purchase order',
        'Check the ordered quantity, net price and invoice verification settings.'
      ),
      ...inherited('matched-invoice'),
      ...inherited('supplier-payment'),
    ],
    ['invoice']
  );
  add(
    'invoice',
    'invoice-block',
    'MIRO with payment block and release',
    [],
    'A stock item was received for RM100. This standard-price example posts a RM120 invoice whose price variance triggers a payment block. Taxes are omitted.',
    [
      doc(
        'PO and receipt history',
        'Compare the invoice against the PO and receipts',
        'Check invoice quantity, net price and delivery costs against the purchasing history.'
      ),
      journal('Supplier invoice · payment block', '', {
        title: 'Post the invoice with a payment block',
        effect:
          'Clear the RM100 receipt value, post the RM20 price difference, and block the RM120 supplier item for payment.',
        debit: [line('GR/IR clearing', 'WRX', 100), line('Price difference', 'PRD', 20)],
        credit: [line('Supplier reconciliation', '', 120)],
      }),
      doc(
        'Invoice payment block status',
        'Review and release · MRBR',
        'Resolve the discrepancy before releasing the invoice for payment.'
      ),
    ],
    ['invoice', 'blocked']
  );
  for (const [id, label, debit] of [
    ['subsequent-debit', 'MIRO subsequent debit', true],
    ['subsequent-credit', 'MIRO subsequent credit', false],
  ]) {
    const stock = ['Inventory', 'BSX'];
    const supplier = ['Supplier reconciliation', ''];
    add(
      'invoice',
      id,
      label,
      [],
      'Value-only adjustment of RM20 to an already-invoiced moving-average-price material. Assume sufficient stock coverage; taxes are omitted.',
      [
        doc(
          'Previously posted invoice',
          'Review the prior invoice',
          'Confirm the original invoice and identify the value adjustment. The invoiced quantity stays the same.'
        ),
        journal(
          'Subsequent invoice or credit memo',
          '',
          pair(
            'Post the ' + (debit ? 'subsequent debit' : 'subsequent credit'),
            'Adjust the supplier balance and inventory value in this example.',
            debit ? stock : supplier,
            debit ? supplier : stock,
            20
          )
        ),
      ],
      ['subsequent']
    );
  }
  add(
    'invoice',
    'credit-memo-flow',
    'MIRO supplier credit memo for a returns PO',
    ['161'],
    'The supplier credits the full RM100 value of returned material.',
    [
      ...inherited('returns-po'),
      doc(
        'PO history and supplier balance',
        'Verify the clearing results',
        'Compare the quantity returned with the quantity credited and check the open supplier balance.'
      ),
    ],
    ['invoice', 'valuation']
  );
  add(
    'adjustment',
    'valuation-setup-flow',
    'Split valuation and valuation type selection',
    [],
    'One material has separately valuated stock categories. Follow the valuation type through purchasing and receipt.',
    [
      doc(
        'Material master · valuation records',
        'Maintain the valuation category and types',
        'Set up the separate valuations and confirm the valuation class and prices for each type.'
      ),
      po(
        'Choose the valuation type',
        'Specify the type being procured according to the material setup.'
      ),
      path(
        'Determine inventory account at receipt',
        'The selected valuation record and OBYC mapping determine the stock G/L in the example.',
        'BSX',
        'Inventory for the selected valuation type'
      ),
      ...inherited('po-stock'),
    ],
    ['master', 'valuation']
  );

  add(
    'issue',
    'batch-determination-flow',
    'Batch determination and goods issue',
    ['201'],
    'Issue a valuated batch-managed material to a cost center using the configured search procedure.',
    [
      doc(
        'Batch search strategy',
        'Review the search criteria',
        'Check the assigned movement type, plant, selection class and batch sort order for the strategy.'
      ),
      doc(
        'MIGO item with batch split',
        'Choose eligible batches',
        'Check available stock and split the issue quantity by batch, using shelf life or other configured criteria.'
      ),
      ...inherited('cost-center'),
    ],
    ['batch', 'valuation']
  );
  add(
    'logistics',
    'project-stock-flow',
    'Project stock procurement and withdrawal',
    ['101', '221'],
    'Assign the procurement requirement to the relevant WBS element. Quantity, ownership and valuation depend on the project stock settings.',
    [
      doc(
        'Project requirement · WBS element',
        'Identify the project stock requirement',
        'Confirm the individual stock segment and whether project stock is valuated.'
      ),
      po('Create the project-assigned PO', 'Review the WBS element and special stock indicator.'),
      doc(
        'Material document · project stock',
        'Receive into the project stock segment',
        'Check the quantity at receipt. Follow the applicable valuated or non-valuated posting route for this item.'
      ),
      doc(
        'Material document',
        'Withdraw stock for the project',
        'Reference the correct WBS and check the value posting for the selected stock and movement configuration.'
      ),
    ],
    ['special', 'valuation']
  );
  add(
    'logistics',
    'sales-order-stock-flow',
    'Sales order stock procurement and delivery',
    [],
    'Procure material for an individual sales order under make-to-order planning.',
    [
      doc(
        'Sales order · planning requirement',
        'Identify the sales order stock segment',
        'Check the material, sales order, item and requirements type.'
      ),
      po(
        'Procure for the sales order',
        'Preserve the assignment to the sales order item through purchasing and receipt.'
      ),
      doc(
        'Material document · sales order stock',
        'Receive the material',
        'Verify the individual stock segment and whether the stock is valuated.'
      ),
      doc(
        'Delivery · material document',
        'Deliver the order',
        'Issue goods from the matching sales order stock segment and check the FI impact for the selected valuation.'
      ),
    ],
    ['special', 'valuation']
  );
  add(
    'logistics',
    'returnable-packaging',
    'Supplier returnable transport packaging',
    [],
    'A supplier owns reusable transport packaging delivered with purchased goods.',
    [
      doc(
        'Goods receipt details',
        'Identify the returnable packages',
        'Separate company-owned goods from supplier-owned transport packaging.'
      ),
      doc(
        'Material document · supplier special stock',
        'Record the receipt and packaging quantities',
        'Track the packaging by supplier while ownership stays with the supplier.'
      ),
      doc(
        'Material document',
        'Return the supplier’s packaging',
        'Clear the tracked quantity using the appropriate packaging movement.'
      ),
    ],
    ['special', 'valuation']
  );
  add(
    'receipt',
    'quality-flow',
    'Goods receipt into quality inspection and release',
    ['101', '321'],
    'Receive 10 valuated units at RM10 each into quality inspection stock.',
    [
      po(
        'Prepare the inspection-relevant PO',
        'Check the material’s inspection settings, expected quantities and inbound delivery if used.'
      ),
      journal('Material document · quality inspection stock', '', {
        ...inherited('po-stock')[0],
        title: 'Post receipt into quality inspection · 101',
      }),
      doc(
        'Inspection lot and usage decision',
        'Inspect and decide on the stock',
        'Record the quality results and choose the stock disposition.'
      ),
      ...inherited('quality-release'),
      invoice(100),
    ],
    ['valuation', 'invoice']
  );

  const billingStep = flows
    .find(item => item.id === 'intercompany-po')
    .demo.postings.find(step => step.document === 'Intercompany billing document');
  const billingExamples = new Map([
    ['sto-intercompany', [2, billingStep]],
    ['third-party', [2, thirdPartyBill]],
  ]);
  const modeledScenarios = [
    ...flows,
    ...posting.scenarios.map(item => {
      const replacement = billingExamples.get(item.id);
      if (!replacement) return item;
      const [position, step] = replacement;
      const steps = item.demo.postings.slice();
      steps[position] = step;
      return {
        ...item,
        demo: example(
          item.demo.setup + ' The billing example uses the amounts shown and excludes tax.',
          ...steps
        ),
      };
    }),
  ];
  const scenarios = Object.freeze(
    modeledScenarios.map(item => ({
      ...item,
      demo: { ...item.demo, postings: root.WorkHubSapMmTcodes.steps(item) },
    }))
  );
  const byId = new Map(scenarios.map(item => [item.id, item]));
  const aliases = {
    receipt: 'gr',
    issue: 'gi',
    adjustment: 'inventory adjustment',
    transfer: 'tp',
    physical: 'pid stock count physical inventory',
  };
  function variant(source, saved) {
    const text = (value, max) => {
      if (typeof value !== 'string' || !value.trim() || value.length > max)
        throw Error('Enter a name, setup, and text for each step.');
      return value.trim();
    };
    if (!source || saved.steps?.length !== source.demo.postings.length)
      throw Error('This variant no longer matches its original scenario.');
    const steps = source.demo.postings.map((step, index) => {
      const changed = saved.steps[index];
      const result = {
        ...step,
        title: text(changed.title, 120),
        effect: text(changed.effect, 1000),
      };
      if (changed.tcodes !== undefined) {
        const codes = changed.tcodes
          .toUpperCase()
          .split(/[\s,]+/)
          .filter(Boolean);
        if (
          codes.length > 8 ||
          codes.some(code => !/^(?:\/[A-Z0-9_]+\/)?[A-Z][A-Z0-9_-]{0,19}$/.test(code))
        )
          throw Error('Enter up to eight valid SAP transaction codes, separated by commas.');
        result.tcodes = [...new Set(codes)];
      }
      if (step.lookup) {
        result.lookup = {
          account: text(changed.lookup.account, 100),
          code: text(changed.lookup.code, 12),
        };
      }
      if (step.debit) {
        for (const side of ['debit', 'credit']) {
          result[side] = step[side].map((_, i) => {
            const row = changed[side][i];
            if (
              !Number.isFinite(row.amount) ||
              row.amount <= 0 ||
              row.amount > 1000000000 ||
              !/^[A-Z0-9/-]{0,12}$/.test(row.code) ||
              !/^[A-Za-z0-9-]{0,12}$/.test(row.gl)
            )
              throw Error('Enter valid G/L values, transaction keys, and positive amounts.');
            return {
              account: text(row.account, 100),
              code: row.code,
              gl: row.gl,
              amount: row.amount,
            };
          });
        }
        const sum = rows => rows.reduce((total, row) => total + Math.round(row.amount * 100), 0);
        if (sum(result.debit) !== sum(result.credit))
          throw Error('Debit and credit must balance at each posting step.');
      }
      return result;
    });
    const movements = saved.movements
      .split(',')
      .map(value => value.trim())
      .filter(Boolean);
    if (movements.length > 12 || movements.some(value => !/^\d{3}(?: [A-Z])?$/.test(value)))
      throw Error('Enter movement codes separated by commas, such as 101, 411 K.');
    return {
      ...source,
      id: saved.id,
      label: text(saved.label, 100),
      movements,
      demo: { setup: text(saved.setup, 1000), postings: steps },
      codes: [
        ...new Set(
          steps
            .flatMap(step =>
              step.lookup
                ? [step.lookup.code]
                : [...(step.debit || []), ...(step.credit || [])].map(row => row.code)
            )
            .filter(Boolean)
        ),
      ],
      sourceId: source.id,
    };
  }
  function install(a, format) {
    const { esc, option } = format;
    let group = '',
      query = '',
      limit = 32,
      savedById = new Map();
    const $ = id => document.getElementById(id);
    const editable = () => a.active() && !!a.owner() && (a.can?.('knowledge', 'edit') ?? true);
    const key = () => 'workhub.sap-mm-variants.v1:' + encodeURIComponent(a.owner());
    const activeEditor = () => document.querySelector('#modal[open] #mmprocEdit');
    const current = () => {
      const stored = JSON.parse(root.localStorage.getItem(key()) || '[]');
      return Array.isArray(stored) ? stored : [];
    };
    function reload() {
      savedById = new Map();
      if (!a.owner()) return;
      try {
        for (const saved of current().slice(0, 60)) {
          try {
            if (!/^variant-[a-z0-9-]+$/.test(saved.id)) continue;
            savedById.set(saved.id, variant(byId.get(saved.sourceId), saved));
          } catch {}
        }
      } catch {}
    }
    const input = (label, name, value, max, required = true) =>
      `<label>${label}<input name="${name}" value="${esc(value ?? '')}" maxlength="${max}"${required ? ' required' : ''}></label>`;
    function edit(item) {
      if (!editable()) return;
      const rows = (side, index, values) =>
        values
          .map((row, i) => {
            const stem = index + '-' + side + '-' + i;
            return `<div class="sapt-edit-grid">${input(side === 'debit' ? 'Debit account' : 'Credit account', stem + '-account', row.account, 100)}${input('G/L number', stem + '-gl', row.gl, 12, false)}${input('Transaction key/modifier', stem + '-code', row.code, 12, false)}<label>Amount (MYR)<input type="number" name="${stem}-amount" value="${row.amount}" min="0.01" max="1000000000" step="0.01" required></label></div>`;
          })
          .join('');
      a.openModal(
        item.sourceId ? 'Maintain scenario variant' : 'Create scenario variant',
        `<form id="mmprocEdit" data-id="${esc(item.id)}" data-access-feature="knowledge">
        ${input('Scenario name', 'label', item.sourceId ? item.label : item.label.slice(0, 88) + ' · Variant', 100)}
        ${input('Movement codes (comma-separated)', 'movements', item.movements.join(', '), 90, false)}
        <label>Setup<textarea name="setup" maxlength="1000" rows="3" required>${esc(item.demo.setup)}</textarea></label>
        ${item.demo.postings.map((step, i) => `<fieldset class="sapt-variant-step"><legend>Step ${i + 1}</legend>${input('Step title', i + '-title', step.title, 120)}${input('SAP GUI T-codes (comma-separated)', i + '-tcodes', step.tcodes?.join(', '), 160, false)}<label>Explanation<textarea name="${i}-effect" maxlength="1000" rows="2" required>${esc(step.effect)}</textarea></label>${step.lookup ? `<div class="sapt-edit-grid">${input('Account selected', i + '-lookup-account', step.lookup.account, 100)}${input('Transaction key/modifier', i + '-lookup-code', step.lookup.code, 12)}</div>` : ''}${step.debit ? rows('debit', i, step.debit) + rows('credit', i, step.credit) : ''}</fieldset>`).join('')}
        <p class="muted">Variants are saved in this browser for this account.</p><p data-mmproc-status role="status"></p>
        <div class="actions"><button class="primary" type="submit">Save variant</button>${item.sourceId ? '<button type="button" data-mmproc-action="delete">Remove variant</button>' : ''}</div>
      </form>`
      );
    }
    function save(form, remove = false) {
      if (activeEditor() !== form) return;
      const item = savedById.get(form.dataset.id) || byId.get(form.dataset.id);
      if (!item || !editable()) return;
      const value = name => form.elements.namedItem(name).value.trim();
      try {
        let list = current();
        if (remove) {
          if (!item.sourceId) return;
          list = list.filter(row => row.id !== item.id);
        } else {
          const saved = {
            id: item.sourceId ? item.id : 'variant-' + root.crypto.randomUUID(),
            sourceId: item.sourceId || item.id,
            label: value('label'),
            setup: value('setup'),
            movements: value('movements'),
            steps: item.demo.postings.map((step, i) => {
              const result = {
                title: value(i + '-title'),
                effect: value(i + '-effect'),
                tcodes: value(i + '-tcodes'),
              };
              if (step.lookup)
                result.lookup = {
                  account: value(i + '-lookup-account'),
                  code: value(i + '-lookup-code').toUpperCase(),
                };
              for (const side of ['debit', 'credit']) {
                if (!step[side]) continue;
                result[side] = step[side].map((_, index) => {
                  const stem = i + '-' + side + '-' + index;
                  return {
                    account: value(stem + '-account'),
                    code: value(stem + '-code').toUpperCase(),
                    gl: value(stem + '-gl'),
                    amount: Number(value(stem + '-amount')),
                  };
                });
              }
              return result;
            }),
          };
          variant(byId.get(saved.sourceId), saved);
          list = list.filter(row => row.id !== saved.id);
          if (list.length >= 60) throw Error('Remove a saved variant before adding another.');
          list.push(saved);
        }
        root.localStorage.setItem(key(), JSON.stringify(list));
        reload();
        update();
        a.closeModal();
      } catch (err) {
        form.querySelector('[data-mmproc-status]').textContent =
          err.message || 'This browser could not save the variant.';
      }
    }
    function results() {
      const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
      return [...savedById.values(), ...scenarios].filter(item => {
        const text = [
          item.label,
          groupLabels[item.group],
          ...item.movements,
          ...item.codes,
          ...item.demo.postings.flatMap(step => step.tcodes || []),
          item.demo.setup,
          aliases[item.group] || '',
        ]
          .join(' ')
          .toLowerCase();
        return (!group || group === item.group) && words.every(word => text.includes(word));
      });
    }
    function cards() {
      const rows = results();
      if (!rows.length)
        return '<p class="mmk-empty">No matching processes. Try a T-code, movement type, or shorter phrase.</p>';
      return (
        '<div class="mmk-grid">' +
        rows
          .slice(0, limit)
          .map(
            item =>
              `<article class="mmk-card"><span class="mmk-topic">${esc(groupLabels[item.group])}${item.sourceId ? ' · My variant' : ''}</span><h3><button type="button" data-mmproc="${esc(item.id)}" class="mmk-card-title">${esc(item.label)}</button></h3>${item.movements.length ? `<p class="mmk-purpose">Movement ${esc(item.movements.join(' · '))}</p>` : ''}<p class="mmk-excerpt">${esc(item.demo.setup)}</p>${editable() ? `<button type="button" class="small" data-mmproc-action="edit" data-id="${esc(item.id)}">${item.sourceId ? 'Maintain variant' : 'Create variant'}</button>` : ''}</article>`
          )
          .join('') +
        '</div>' +
        (rows.length > limit
          ? '<div class="actions"><button type="button" data-mmproc-action="more">Show more scenarios</button></div>'
          : '')
      );
    }
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'sap-mm-scenarios',
      () => ({ group, query }),
      saved => ({ group, query } = saved)
    );
    function update() {
      rememberFilters?.(a.owner());
      $('mmprocCount').textContent = results().length + ' scenarios';
      $('mmprocResults').innerHTML = cards();
    }
    document.addEventListener('input', event => {
      if (!a.active() || event.target.id !== 'mmprocQuery') return;
      query = event.target.value;
      limit = 32;
      update();
    });
    document.addEventListener('change', event => {
      if (!a.active() || event.target.id !== 'mmprocGroup') return;
      group = event.target.value;
      limit = 32;
      update();
    });
    document.addEventListener('click', event => {
      if (!a.active()) return;
      const button = event.target.closest?.('[data-mmproc-action]');
      if (button?.dataset.mmprocAction === 'edit') {
        const item = savedById.get(button.dataset.id) || byId.get(button.dataset.id);
        if (item) edit(item);
      }
      if (button?.dataset.mmprocAction === 'delete') {
        const form = $('mmprocEdit');
        if (form) save(form, true);
      }
      if (button?.dataset.mmprocAction === 'more') {
        const position = limit;
        limit += 32;
        update();
        $('mmprocResults').querySelectorAll('[data-mmproc]')[position]?.focus();
      }
      const id = event.target.closest?.('[data-mmproc]')?.dataset.mmproc;
      const item = savedById.get(id) || byId.get(id);
      if (item) a.open(item);
    });
    document.addEventListener('submit', event => {
      if (!a.active() || event.target.id !== 'mmprocEdit') return;
      event.preventDefault();
      save(event.target);
    });
    root.addEventListener('storage', event => {
      if (event.key !== key()) return;
      reload();
      if (a.active() && $('mmprocResults')) update();
    });
    return {
      sync() {
        if (!editable() && activeEditor()) a.closeModal();
      },
      reset() {
        if (activeEditor()) a.closeModal();
        group = query = '';
        limit = 32;
        reload();
      },
      render() {
        rememberFilters?.(a.owner());
        reload();
        return `<section class="mmk-workspace sapt-workspace" data-access-feature="knowledge"><header class="mmk-hero sapt-hero"><div><h2>SAP MM Scenarios</h2><p>Follow each process step and open its purchasing, material, and accounting documents.</p></div></header><div class="mmk-controls"><label>Search scenarios<input id="mmprocQuery" value="${esc(query)}" maxlength="200" placeholder="Try MI07, 201, or intercompany return" type="search"></label><label>Process area<select id="mmprocGroup">${option('', 'All process areas', group)}${Object.entries(
          groupLabels
        )
          .map(([key, title]) => option(key, title, group))
          .join(
            ''
          )}</select></label></div><div class="mmk-results-head"><h3>Process library</h3><span id="mmprocCount" role="status">${results().length} scenarios</span></div><div id="mmprocResults">${cards()}</div></section>`;
      },
    };
  }
  root.WorkHubSapMmProcesses = { scenarios, byId, groupLabels, install };
})(typeof window === 'undefined' ? globalThis : window);
