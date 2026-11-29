/** SAP ECC field reference. Examples are illustrative, and each transaction links to SAP documentation. */
(function (root) {
  'use strict';

  const sources = {
    po: [
      'SAP ERP · Purchase order single-screen transaction',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/7e80b65334e6b54ce10000000a174cb4.html?locale=en-US',
    ],
    layout: [
      'SAP Learning · Purchasing document field selection',
      'https://learning.sap.com/courses/cross-functional-customizing-in-sap-s-4hana-materials-management/adjusting-the-screen-layout-of-purchasing-documents',
    ],
    free: [
      'SAP ERP · Purchase order without a material master',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/c17eb65334e6b54ce10000000a174cb4.html',
    ],
    item: [
      'SAP ERP · Purchasing item categories',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/a37eb65334e6b54ce10000000a174cb4.html',
    ],
    org: [
      'SAP ERP · Purchasing organization',
      'https://help.sap.com/docs/SAP_ERP/cb7b96d71e9c486e897c8fb57d5669a8/a314c453f57eb44ce10000000a174cb4.html',
    ],
    inco: [
      'SAP Support · Incoterms in purchasing',
      'https://help.sap.com/docs/SUPPORT_CONTENT/spmm/3362168192.html',
    ],
    partners: [
      'SAP ERP · Partner determination',
      'https://help.sap.com/docs/SAP_ERP/82265744ff764efb8b48ef431235214c/34eabe532789b44ce10000000a174cb4.html',
    ],
    price: [
      'SAP ERP · Conditions and price determination',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/cf7fb65334e6b54ce10000000a174cb4.html',
    ],
    units: [
      'SAP ERP · Units of measure in purchase orders',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/af7eb65334e6b54ce10000000a174cb4.html',
    ],
    acct: [
      'SAP ERP · Entering account assignments',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/b47db65334e6b54ce10000000a174cb4-103.html',
    ],
    acctstatus: [
      'SAP KBA 2324523 · Incompatible G/L field selection',
      'https://userapps.support.sap.com/sap/support/knowledge/en/2324523',
    ],
    acctgl: [
      'SAP Community · Free-text PO account proposal example',
      'https://community.sap.com/t5/enterprise-resource-planning-blog-posts-by-members/a-step-by-step-guide-to-automatic-account-determination-in-sap-mm-fi/ba-p/14146163',
    ],
    acctgr: [
      'SAP ERP · Invoices with account assignment',
      'https://help.sap.com/docs/SAP_ERP_SPV/98eed63ea3a544af84eb972dc68b0e84/d339b953495bb44ce10000000a174cb4.html',
    ],
    copygr: [
      'SAP KBA 2856809 · GR indicator copied from a requisition',
      'https://userapps.support.sap.com/sap/support/knowledge/en/2856809',
    ],
    deliver: [
      'SAP Help · Delivery Completed and remaining quantities',
      'https://help.sap.com/doc/saphelp_em700_ehp01/7.0.1/en-US/c7/51a6390f515130e10000000a114084/content.htm?no_cache=true',
    ],
    tolerances: [
      'SAP Learning · Delivery tolerances and plant setting OMCD',
      'https://learning.sap.com/courses/inventory-management-and-physical-inventory-in-sap-s-4hana/applying-tolerances-and-the-delivery-completed-indicator',
    ],
    follow: [
      'SAP ECC EHP4 · Follow-on activities for completed PO items',
      'https://help.sap.com/doc/7ff139b51158470f98d1a99ff6b436f0/6.04.19/en-US/Chapter_21__Procurement_and_Logistics_ExecutionE.PDF',
    ],
    griv: [
      'SAP Support · GR-based invoice verification',
      'https://help.sap.com/docs/SUPPORT_CONTENT/erpscm/3362168403.html',
    ],
    final: [
      'SAP Help · Final Invoice indicator',
      'https://help.sap.com/saphelp_em700_ehp01/helpdata/en/d6/ddf3381dddde14e10000000a114084/content.htm?no_cache=true',
    ],
    confirmation: [
      'SAP Support · Purchasing confirmations and GR assignment',
      'https://help.sap.com/docs/SUPPORT_CONTENT/spmm/3362168302.html',
    ],
    pr: [
      'SAP ERP · Purchase requisition transactions',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/c680b65334e6b54ce10000000a174cb4.html',
    ],
    sourcing: [
      'SAP ERP · Determining the source of supply',
      'https://help.sap.com/docs/sap_erp/85d3fce10e264972a0155c8b46ecf93b/79bbb853dcfcb44ce10000000a174cb4.html',
    ],
    sourceList: [
      'SAP ERP · Maintaining a source list manually',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/7b7fb65334e6b54ce10000000a174cb4.html',
    ],
    quota: [
      'SAP ERP · Calculating the quota rating',
      'https://help.sap.com/docs/SAP_ERP_SPV/967e1c2a6a8c4183b7e07d28e7574445/907fb65334e6b54ce10000000a174cb4.html',
    ],
    quotaEntry: [
      'SAP ERP · Maintaining quota arrangements',
      'https://help.sap.com/docs/SAP_ERP/698b19fa88b846359bc611f11184c810/8d7fb65334e6b54ce10000000a174cb4.html',
    ],
    info: [
      'SAP ERP · Prices and conditions in info records',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/4e7fb65334e6b54ce10000000a174cb4.html',
    ],
    gr: [
      'SAP ERP · Posting a goods receipt',
      'https://help.sap.com/docs/SAP_ERP/e054164e736046be90f4aec602391321/143fde531ed3424de10000000a174cb4.html',
    ],
    move: [
      'SAP ERP · The movement type concept',
      'https://help.sap.com/docs/SAP_ERP/a70c5fce76eb44adb0c86a9d3059e4dd/1663bd534f22b44ce10000000a174cb4.html',
    ],
    invoice: [
      'SAP ERP · Online invoice verification',
      'https://help.sap.com/docs/SAP_ERP/98eed63ea3a544af84eb972dc68b0e84/bd0bb9537cceb44ce10000000a174cb4.html',
    ],
    invoiceHead: [
      'SAP ERP · Invoice document header data',
      'https://help.sap.com/docs/sap_erp/98eed63ea3a544af84eb972dc68b0e84/c16fb6531de6b64ce10000000a174cb4.html',
    ],
    invoiceTol: [
      'SAP ERP · Invoice verification tolerances',
      'https://help.sap.com/docs/SAP_ERP_SPV/98eed63ea3a544af84eb972dc68b0e84/8770b6531de6b64ce10000000a174cb4.html',
    ],
    duplicate: [
      'SAP ERP · Duplicate invoice check',
      'https://help.sap.com/docs/SAP_ERP_SPV/98eed63ea3a544af84eb972dc68b0e84/a971b6531de6b64ce10000000a174cb4.html',
    ],
    material: [
      'SAP ERP · Creating a material master record',
      'https://help.sap.com/docs/SAP_ERP/92419cca24534eaebb91b731261d911a/9f94d7531a4d414de10000000a174cb4.html',
    ],
    sector: [
      'SAP ERP · Industry sectors and field references',
      'https://help.sap.com/docs/SAP_ERP/96bf9ad642cf4b26a29595e3d573fb8c/9a7cbd534f22b44ce10000000a174cb4.html',
    ],
    valuation: [
      'SAP Support · Material valuation',
      'https://help.sap.com/docs/SUPPORT_CONTENT/ldm/3363506413.html',
    ],
    priceControl: [
      'SAP ERP · Standard and moving average price control',
      'https://help.sap.com/docs/SAP_ERP/e4d7eb053c62465885b669e169116aa6/6a5eb6531de6b64ce10000000a174cb4.html',
    ],
    service: [
      'SAP Help · Recording services for a purchase order',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/af9ef57f504840d2b81be8667206d485/0ad9bb53707db44ce10000000a174cb4.html',
    ],
    acceptance: [
      'SAP Help · Classic service acceptance',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/af9ef57f504840d2b81be8667206d485/c01cbf53d25ab64ce10000000a174cb4.html',
    ],
    stock: [
      'SAP Help · Stock overview by organizational level',
      'https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/9905622a5c1f49ba84e9076fc83a9c2c/b8fbc492055a4801b92456ff68a6d971.html',
    ],
    obyc: [
      'SAP Support · Automatic account determination',
      'https://help.sap.com/docs/SUPPORT_CONTENT/fiaccounting/3361880193.html',
    ],
    omjj: [
      'SAP Support · Movement type configuration',
      'https://help.sap.com/docs/SUPPORT_CONTENT/sewm/5597019225.html?locale=en-US',
    ],
    contract: [
      'SAP ERP · Purchasing contracts',
      'https://help.sap.com/docs/SAP_ERP/6cfdc7caaef746cd9c7543e32e7e87c0/9906b753128eb44ce10000000a174cb4.html?q=ME81&version=6.18.latest',
    ],
    scheduling: [
      'SAP ERP · Scheduling agreements',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/217fb65334e6b54ce10000000a174cb4.html?version=6.06.latest',
    ],
    zones: [
      'SAP ERP · Firm, trade-off and planning zones',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/2d7fb65334e6b54ce10000000a174cb4.html',
    ],
    physical: [
      'SAP ERP · Physical inventory',
      'https://help.sap.com/docs/SAP_ERP/6cfdc7caaef746cd9c7543e32e7e87c0/4407b753128eb44ce10000000a174cb4.html',
    ],
    zero: [
      'SAP ERP · Setting zero count',
      'https://help.sap.com/docs/SAP_ERP_SPV/96bf9ad642cf4b26a29595e3d573fb8c/4861bd534f22b44ce10000000a174cb4.html',
    ],
    piDiff: [
      'SAP ERP · Posting inventory differences',
      'https://help.sap.com/docs/SAP_ERP_SPV/96bf9ad642cf4b26a29595e3d573fb8c/5161bd534f22b44ce10000000a174cb4.html',
    ],
    releaseInvoice: [
      'SAP Support · Invoice release',
      'https://help.sap.com/docs/SUPPORT_CONTENT/spmm/3362167830.html',
    ],
    lists: [
      'SAP ERP · Purchasing document list selection parameters',
      'https://help.sap.com/docs/SAP_ERP/967e1c2a6a8c4183b7e07d28e7574445/c37fb65334e6b54ce10000000a174cb4.html?version=6.06.latest',
    ],
    materialDocs: [
      'SAP Help · MB51 material document list',
      'https://help.sap.com/docs/SCMCSLMPC/d9bb3b5ddc0945d491068fad15060d5c/24bd8b6ed25d439eb308db4460a97872.html',
    ],
    reverseInvoice: [
      'SAP Support · Cancel invoice document in MR8M',
      'https://help.sap.com/docs/SUPPORT_CONTENT/abap/3353523699.html',
    ],
  };
  const groups = [];
  const p = (setting, detail) => ({ setting, detail });
  const screen = (path, rows) => ({ path, rows });
  const book = (codes, title, area, refs, screens) => {
    const [code, ...aliases] = codes.split(' ');
    groups.push({
      code,
      aliases,
      title,
      area,
      refs: refs.split(' '),
      fields: screens.flatMap(({ path, rows }) =>
        rows.map(([key, name, value, purpose, config, followOn, related = '']) => ({
          key,
          name,
          value,
          purpose,
          config,
          followOn,
          path,
          refs: related.split(' ').filter(Boolean),
        }))
      ),
    });
  };
  const poLayout =
    'SPRO → Materials Management → Purchasing → Purchase Order → Define Screen Layout at Document Level';
  const prLayout =
    'SPRO → Materials Management → Purchasing → Purchase Requisition → Define Screen Layout at Document Level';
  const ome9 = 'OME9 · Purchasing → Account Assignment → Maintain Account Assignment Categories';
  const omcd =
    'OMCD · Inventory Management and Physical Inventory → Goods Receipt → Set Delivery Completed Indicator';
  const omcq =
    'OMCQ · Inventory Management and Physical Inventory → Define Attributes of System Messages';
  const omr6 = 'OMR6 · Logistics Invoice Verification → Invoice Block → Set Tolerance Limits';
  const fieldSelection = p(
    poLayout,
    'The active field selection can affect entry status. The value itself comes from the purchasing document, defaults, or master data.'
  );
  const prSelection = p(
    prLayout,
    'Check the field selection for the requisition type and activity. Copied or system-generated requisitions can carry a proposed value.'
  );
  const movement = p(
    'OMJJ · Inventory Management and Physical Inventory → Movement Types',
    'The movement type drives the goods movement checks, permitted stock updates, and relevant fields.'
  );
  const sourceData = p(
    'Purchasing → Source Determination',
    'The values are maintained as purchasing master data. Source list and quota usage settings determine which records are relevant to automatic selection.'
  );
  const infoData = p(
    'ME11 / ME12 · Purchasing info record',
    'This is vendor/material purchasing master data. Whether this value carries into a PO depends on the chosen source, purchasing organization, plant and procurement category.'
  );
  const priceRules = p(
    'Purchasing → Conditions → Define Price Determination Process',
    'The calculation schema and condition types control how prices and surcharges are found, calculated and changed.'
  );
  const invoiceTolerance = p(
    omr6,
    'Maintain tolerance limits for the company code and relevant variance key.'
  );
  const materialFields = p(
    'OMS9 · Material Master → Field Selection',
    'The combined field references affect whether the field is required, optional, displayed or suppressed. View and organizational level also matter.'
  );
  const report = p(
    'Report selection variants and authorizations',
    'Variants can fill or protect selection values. The result reads existing records and respects user access.'
  );
  const display = p(
    'Document status and authorizations',
    'This value is displayed from the selected document or calculated from its lines. User and document status govern whether the related business action is available.'
  );

  book('ME21N ME22N ME23N', 'Purchase order', 'Purchasing', 'po layout', [
    screen('Header → Order', [
      [
        'document-type',
        'Document Type',
        'NB · Standard PO',
        'Classifies the purchase order and determines the rules SAP applies to the document.',
        p(
          'Purchasing → Purchase Order → Define Document Types',
          'Check allowed item categories, number range assignment and the field selection key for the document type.'
        ),
        'A different type can change which fields are mandatory and which items can be entered. Review those rules before copying the same item into another PO type.',
      ],
      [
        'vendor',
        'Vendor',
        '300100 · Atlas Supply',
        'Identifies the supplier for the purchase order.',
        p(
          'Vendor purchasing data and partner determination',
          'The vendor master supplies purchasing defaults for the organization. Partner schemas can supply roles such as ordering address, goods supplier and invoicing party.'
        ),
        'Changing the vendor during creation can change prices, currency and partner defaults. An invoicing party different from the ordering vendor may be used when partner data permits it.',
        'partners price',
      ],
      [
        'document-date',
        'Document Date',
        '30 Nov 2026',
        'Records the date of the purchasing document.',
        fieldSelection,
        'Changing the document date affects the date recorded on the purchase order. Check the pricing date rule separately when conditions must be valid on a particular date.',
        'price',
      ],
    ]),
    screen('Header → Org. Data', [
      [
        'purch-org',
        'Purchasing Organization',
        '1000',
        'Identifies the organization responsible for procurement and supplier negotiations.',
        p(
          'Enterprise Structure → Assignment → Materials Management',
          'Verify the purchasing organization assignments to company code and plant. The organization also determines which vendor purchasing data is relevant.'
        ),
        'A vendor or info record maintained under a different purchasing organization may be unavailable or give different prices.',
        'org price',
      ],
      [
        'purch-group',
        'Purchasing Group',
        '001',
        'Identifies the buyer or buying team handling the order.',
        p(
          'Purchasing → Create Purchasing Groups',
          'The group code is configured centrally. The PO may propose it from purchasing defaults or a reference document.'
        ),
        'Changing the group changes buyer responsibility and which group-based purchasing lists pick up the order.',
      ],
      [
        'company-code',
        'Company Code',
        '1000',
        'Identifies the accounting entity for the purchase order.',
        p(
          'Enterprise Structure → Assignment',
          'Company code, plant and purchasing organization assignments must be compatible with the procurement process.'
        ),
        'An inconsistent company code and plant can block PO entry. Later accounting uses the company code context.',
        'org',
      ],
    ]),
    screen('Header → Delivery/Invoice', [
      [
        'currency',
        'Currency',
        'MYR',
        'Sets the currency in which the vendor order is priced.',
        p(
          'Vendor purchasing data and currency settings',
          'Check the vendor order currency, reference document and exchange-rate settings. The calculation schema governs how purchase conditions are evaluated.'
        ),
        'Prices in another currency are converted as applicable. Verify the PO total and invoice currency when the supplier quotes in a different currency.',
        'price',
      ],
      [
        'exchange-rate',
        'Exchange Rate',
        '1.00000',
        'Relates the PO currency to the company code currency.',
        p(
          'Financial Accounting → Currencies → Enter Exchange Rates',
          'Check the currency pair, applicable rate and date. The fixed-rate indicator is a separate document setting.'
        ),
        'For a foreign-currency PO, check the conversion used at invoice entry. A manually fixed PO exchange rate restricts subsequent use of another rate.',
      ],
      [
        'terms-payment',
        'Terms of Payment',
        '0001',
        'Carries the agreed payment terms on the order.',
        p(
          'FI → Accounts Receivable and Accounts Payable → Maintain Terms of Payment',
          'The code defines payment timing rules. Check vendor purchasing data and reference documents for the proposed PO value.'
        ),
        'At invoice entry, verify payment terms and baseline date before interpreting the due date. The PO term alone does not show when FI will pay the invoice.',
        'invoiceHead',
      ],
      [
        'incoterms',
        'Incoterms',
        'FCA',
        'Records the agreed delivery rule and allocation of transport responsibilities.',
        p(
          'Purchasing → Vendor Master and Incoterms settings',
          'Check the vendor purchasing data for the proposal. Available fields and inheritance depend on release and purchasing setup.'
        ),
        'The order communicates the selected delivery terms. If freight must post separately, also check the relevant pricing condition and its account setup.',
        'inco price',
      ],
      [
        'incoterms-location',
        'Incoterms Location / Part 2',
        'Shah Alam',
        'Names the location associated with the agreed Incoterm.',
        p(
          'Incoterms setup and vendor purchasing data',
          'Check the location requirements for the configured Incoterm and the value inherited into the PO.'
        ),
        'Changing the named location changes the delivery instruction printed or communicated on the order. Review it together with the Incoterm.',
        'inco',
      ],
    ]),
    screen('Header → Partners', [
      [
        'partner-role',
        'Partner Function',
        'Invoicing party',
        'Identifies which role a business partner performs on the PO.',
        p(
          'Purchasing → Partner Determination',
          'Check partner roles, partner schema and assignment to the purchasing scenario, along with vendor partner data.'
        ),
        'An allowed alternate invoicing party can change the partner proposed for invoice processing. Partner function alone does not change the ordering vendor.',
        'partners',
      ],
      [
        'partner-number',
        'Partner Number',
        '300125',
        'Identifies the vendor assigned to the partner role.',
        p(
          'Vendor master partner data and partner schema',
          'The schema governs applicable roles. Vendor master data and the PO provide the partner number.'
        ),
        'A changed partner can alter whose address appears or who is proposed for the role. Check the role before interpreting the number.',
        'partners',
      ],
    ]),
    screen('Item Overview', [
      [
        'account-category',
        'Account Assignment Category',
        'K · Cost Center',
        'Tells SAP which kind of object bears the item cost. K calls for cost center account assignment.',
        p(
          ome9 + ' · ' + poLayout,
          'OME9 defines the category and its account assignment rules. PO field selection governs entry status of the category field itself.'
        ),
        'Changing the category changes the fields, such as cost center or asset, that must be supplied. A copied requisition and item category can limit the valid combination.',
        'acct item',
      ],
      [
        'item-category',
        'Item Category',
        'Standard (blank)',
        'Selects the procurement behavior for the item, such as standard, subcontracting, consignment or services.',
        p(
          'Purchasing → Purchase Order → Define Document Types',
          'Check which item categories are allowed for the document type and the permitted account assignment combinations.'
        ),
        'Switching to a different item category can change whether a material, goods receipt, invoice or service entry sheet is applicable.',
        'item',
      ],
      [
        'material',
        'Material',
        'MAT-100',
        'Identifies the material master record being purchased.',
        fieldSelection,
        'A material ID can supply description, unit and purchasing data. For a permitted free-text item, supply the description, group and any required account assignment.',
        'free item units',
      ],
      [
        'short-text',
        'Short Text',
        'Office supplies',
        'Describes what is ordered for the buyer, supplier and receiving process.',
        fieldSelection,
        'Free-text purchase orders rely on this description to identify the order item. Correcting the text does not replace a material ID on a coded item.',
        'free',
      ],
      [
        'material-group',
        'Material Group',
        'OFFICE',
        'Classifies the item for purchasing and reporting.',
        p(
          'Purchasing → Material Master → Entry Aids for Items Without a Material Master',
          'The group can be entered or copied from the material. For a free-text expense PO, the configured mapping can supply a valuation class for the G/L proposal.'
        ),
        'If a free-text K item has a blank G/L, check the group-to-valuation-class mapping and then the relevant GBB modifier and OBYC entry.',
        'free acctgl',
      ],
      [
        'quantity',
        'Order Quantity',
        '100',
        'Number of order units requested from the supplier.',
        fieldSelection,
        'Partial receipts can be posted against the item. If the supplier delivers more than the ordered quantity, the item overdelivery settings determine the permitted total.',
        'tolerances',
      ],
      [
        'order-unit',
        'Order Unit',
        'BOX',
        'Specifies the unit the buyer orders from the supplier.',
        p(
          'Material master and purchasing info record',
          'Review order unit and maintained conversions. Purchasing document settings can limit whether an alternative order unit is accepted.'
        ),
        'An order in BOX can post stock in EA using the maintained conversion. Check the ratio before interpreting open quantity or received stock.',
        'units',
      ],
      [
        'delivery-date',
        'Delivery Date',
        '10 Dec 2026',
        'Requested delivery date for the PO item or schedule line.',
        fieldSelection,
        'Changing the date changes the requested schedule and can affect when the item is considered due. Review all schedule lines when delivery is split.',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Identifies the receiving or consuming plant for the item.',
        p(
          'Enterprise Structure → Assignment → Materials Management',
          'The plant and purchasing organization must be set up for the purchasing scenario. Plant data in the material and source records may differ.'
        ),
        'Changing plant can change the storage location choices, material availability and relevant valuation or source data.',
        'org',
      ],
      [
        'storage-location',
        'Storage Location',
        '0001',
        'Identifies the intended storage location within the receiving plant.',
        p(
          'Enterprise Structure → Definition → Materials Management → Maintain Storage Location',
          'Maintain valid plant/location assignments. The actual PO entry or proposal can depend on material and document data.'
        ),
        'At GR, check the destination location and whether the movement allows changing it. Stock posted to one location will be shown under that location in stock reports.',
        'gr stock',
      ],
      [
        'net-price',
        'Net Price',
        '125.00',
        'Shows the item net price per price unit in the PO currency.',
        priceRules,
        'Changing the price changes the PO value used in invoice comparison. A supplier invoice with a higher price can be posted with a payment block when tolerance checks apply.',
        'price invoiceTol',
      ],
      [
        'price-unit',
        'Price Unit (Per)',
        '10',
        'Defines how many order price units the quoted price covers.',
        priceRules,
        'MYR 125 per 10 EA is MYR 12.50 per EA. Entering a price unit of 1 instead changes the line value by a factor of ten in this example.',
        'units',
      ],
      [
        'order-price-unit',
        'Order Price Unit',
        'EA',
        'Defines the unit of measure used for pricing when it differs from the order unit.',
        p(
          'Material master, purchasing info record and PO unit conversion',
          'Check the conversion between the order unit and order price unit. The number of priced units per quoted price is maintained separately.'
        ),
        'A PO ordered by BOX can be priced by EA. Incorrect conversion can cause a value or quantity variance at invoice verification.',
        'units invoiceTol',
      ],
    ]),
    screen('Item Details → Delivery Schedule', [
      [
        'schedule-date',
        'Schedule Line Delivery Date',
        '10 Dec 2026',
        'Schedules part of the item quantity for a specific delivery date.',
        p(
          poLayout,
          'Schedule line dates are item data. When entered with reference, review the dates copied or derived.'
        ),
        'You can plan two deliveries for the same PO item by entering separate schedule lines for different dates.',
      ],
      [
        'schedule-qty',
        'Scheduled Quantity',
        '60',
        'Allocates part of the ordered quantity to one schedule line.',
        fieldSelection,
        'Review the schedule quantities before interpreting a late delivery or the requested date for the remaining quantity.',
      ],
    ]),
    screen('Item Details → Delivery', [
      [
        'goods-receipt',
        'Goods Receipt',
        true,
        'Indicates that goods receipt is expected for this item.',
        p(
          ome9 + ' · Purchasing item category',
          'Account assignment and item category affect whether a GR is expected, proposed, or can be changed.'
        ),
        'A PO item marked for GR can be received in MIGO when its item category and status permit. Invoice receipt and GR-based IV are separate controls.',
        'item griv',
      ],
      [
        'gr-nonvaluated',
        'GR Non-Valuated',
        true,
        'Records a receipt without valuating the GR for the applicable account-assigned PO item.',
        p(
          ome9,
          'Check the category default and the value copied from a source requisition. Changing the category on a referenced PO may leave the copied indicator unchanged.'
        ),
        'For a standard K item with this selected, MIGO records the receipt and the expense posts at MIRO. With a valuated GR, the cost is posted at receipt and GR/IR clears at invoice.',
        'acctgr copygr',
      ],
      [
        'delivery-completed',
        'Delivery Completed',
        true,
        'Closes the PO item for expected delivery. SAP treats its open PO quantity as zero even if the supplier delivered less than ordered.',
        p(
          omcd + ' · ' + omcq,
          'OMCD controls automatic completion by receiving plant when the delivered quantity is within the PO tolerances. For the ECC follow-on check introduced with LOG_MMFI_P2P, verify whether M7 433 is active and set to Error. The automatic tick and the posting block are separate settings.'
        ),
        'Order 100 and receive 96 with a 5% underdelivery tolerance. If the item is completed, the open quantity reads zero. If another two arrive, a subsequent GR can still post in MIGO if the normal checks pass. M7 433 set to Error blocks that subsequent partial GR when the follow-on check is active. The overdelivery limit also applies.',
        'deliver tolerances follow',
      ],
      [
        'under-tolerance',
        'Underdelivery Tolerance',
        '5.0%',
        'Sets how far below the ordered quantity a delivery may be while within tolerance.',
        p(
          omcd + ' · Purchasing Value Keys',
          'The tolerance can be entered on the PO or proposed from purchasing master data. The receiving plant setting determines whether a receipt within range can automatically complete the item.'
        ),
        'For 100 ordered, 96 is within a 5% shortfall. With automatic completion active, that receipt can close the item for delivery.',
        'tolerances deliver',
      ],
      [
        'over-tolerance',
        'Overdelivery Tolerance',
        '2.0%',
        'Sets the allowed excess relative to ordered quantity.',
        p(
          'Purchasing → Material Master → Define Purchasing Value Keys',
          'Check the PO item value and its defaults from the purchasing value key or info record. Unlimited Overdelivery is a separate checkbox.'
        ),
        'With 100 ordered and 2% allowed, a new total of 102 is within the limit. A total of 103 exceeds it when unlimited overdelivery is off.',
        'tolerances',
      ],
      [
        'unlimited-over',
        'Unlimited Overdelivery',
        false,
        'Allows receipts above the ordered quantity without a percentage cap when selected.',
        p(
          poLayout + ' · Purchasing master data',
          'Check the effective item indicator and whether purchasing field selection allows entry.'
        ),
        'Selecting it removes the item overdelivery cap. Delivery Completed and other movement checks can still affect whether a receipt posts.',
        'tolerances follow',
      ],
      [
        'stock-type',
        'Stock Type',
        'Unrestricted use',
        'Indicates the intended stock category for a stock procurement receipt.',
        p(
          'Inventory Management and Quality Management setup',
          'Check the applicable movement and the material’s quality inspection settings. QM can determine the stock category at GR.'
        ),
        'Quality inspection stock and unrestricted stock are displayed separately. Verify the posted stock type before expecting an issue from unrestricted stock.',
        'move stock',
      ],
      [
        'gr-processing',
        'GR Processing Time',
        '2 days',
        'Allows time after physical receipt before the material is assumed available.',
        p(
          'Material master → MRP data',
          'The planning value is maintained per plant. Check the applicable calendar and the value on this item.'
        ),
        'An arrival on one date can yield a later availability date in planning. Check receipt date and availability date separately.',
      ],
    ]),
    screen('Item Details → Invoice', [
      [
        'invoice-receipt',
        'Invoice Receipt',
        true,
        'Indicates that an invoice is expected for the PO item.',
        p(
          ome9 + ' · Purchasing item category',
          'The procurement category and account assignment can influence whether the indicator is proposed or allowed.'
        ),
        'An item without an expected invoice follows its own settlement rules. For example, consignment stock procurement is settled separately from a normal PO invoice.',
        'item',
      ],
      [
        'gr-based-iv',
        'GR-Based Invoice Verification',
        true,
        'Matches invoice quantities for the goods to specific receipt documents.',
        p(
          'Vendor purchasing data / Purchasing info record',
          'Check the default in master data and PO item field selection. The final PO indicator governs this item.'
        ),
        'If only six of ten units have been received, MIRO uses the applicable receipt as its basis for the goods. Planned delivery costs have separate processing rules.',
        'griv',
      ],
      [
        'final-invoice',
        'Final Invoice',
        true,
        'Indicates that further invoices are no longer expected and clears the remaining PO commitment as applicable.',
        p(
          'ECC LOG_MMFI_P2P · Logistics Invoice Verification message settings',
          'The indicator can be set at item level. Review M8 705 and M8 707 if the follow-on check is active and invoice posting is restricted.'
        ),
        'A later invoice can still be entered in standard processing. When the relevant ECC follow-on message is an error, the additional partial invoice can be rejected.',
        'final follow',
      ],
      [
        'tax-code',
        'Tax Code',
        'Example input tax code',
        'Supplies the tax treatment for the item.',
        p(
          'FI → Financial Accounting Global Settings → Tax on Sales/Purchases',
          'Tax codes and rates depend on the applicable country and tax procedure. The purchase source or document can supply a proposal.'
        ),
        'Check the tax code again in MIRO. Changing the code can change calculated tax and the gross invoice balance.',
        'invoiceHead',
      ],
    ]),
    screen('Item Details → Account Assignment', [
      [
        'gl-account',
        'G/L Account',
        '610000 · Office supplies',
        'Identifies which expense or other applicable posting account the item will use.',
        p(
          'OBYC · Configure Automatic Postings / ' + ome9,
          'For a free-text K item, trace the material group valuation class and the account modifier assigned to K, commonly VBR, to the GBB proposal. Check FI field status when SAP rejects a proposed account.'
        ),
        'The default proposal can remain blank if the matching setup is missing. If the PO accepts the account, a valuated GR and a non-valuated GR post the expense at different steps.',
        'acctgl acctstatus acctgr',
      ],
      [
        'cost-center',
        'Cost Center',
        'CC-IT',
        'Identifies the department or responsibility that bears the cost.',
        p(
          ome9 + ' · CO cost center master data',
          'The category controls the field requirement. Valid cost centers are maintained separately, with company code and validity data.'
        ),
        'A different valid cost center charges a different department. For category K, check both the cost center and the G/L field status if posting is rejected.',
        'acct acctstatus',
      ],
      [
        'asset',
        'Asset / Subnumber',
        '400001 / 0000',
        'Identifies the fixed asset charged when the item uses asset account assignment.',
        p(
          ome9 + ' · FI-AA asset master',
          'Asset account assignment determines which asset details are required. The asset and subnumber come from the asset master.'
        ),
        'Selecting another valid asset changes the acquisition target. The GR valuation and FI-AA setup determine the timing of the asset posting.',
        'acct acctgr',
      ],
      [
        'internal-order',
        'Order',
        '400100',
        'Assigns a cost to an internal order in order-based procurement.',
        p(
          ome9 + ' · CO internal order master',
          'The category controls the requirement. The order master and status control whether it can receive postings.'
        ),
        'An order that is closed for postings can be rejected even if the PO field is populated.',
      ],
      [
        'wbs',
        'WBS Element',
        'PRJ-001.01',
        'Identifies a project work breakdown structure element for project-related costs.',
        p(
          ome9 + ' · PS master data',
          'The category and FI field status determine the requirement. Project data determines which WBS element is usable.'
        ),
        'The cost can be captured against the WBS when valid. A mandatory or suppressed field mismatch can cause an error such as ME 045.',
        'acct acctstatus',
      ],
      [
        'distribution',
        'Distribution',
        'By quantity',
        'Defines how the item is split among multiple account assignments.',
        p(
          ome9 + ' · PO account assignment',
          'Check which distribution method is applicable for the purchasing scenario and whether the item supports account assignment splitting.'
        ),
        'A 60/40 quantity split can allocate a valuated receipt or invoice across two cost centers. Partial invoicing can apply a separate distribution rule.',
        'acct acctgr',
      ],
    ]),
    screen('Item Details → Conditions', [
      [
        'condition-type',
        'Condition Type',
        'Configured freight type',
        'Identifies a pricing component such as base price, discount, tax condition, or freight.',
        priceRules,
        'A planned delivery cost can appear separately in invoice verification. Check the calculation schema and the account or accrual keys on the condition step when investigating postings.',
        'price acct',
      ],
      [
        'condition-rate',
        'Condition Rate',
        '15.00 MYR',
        'Stores the price, amount or percentage applied by the condition.',
        priceRules,
        'A rate change can affect item net value or a separate delivery cost. Check the condition category, calculation basis and active/inactive status before interpreting the total.',
        'price',
      ],
      [
        'condition-value',
        'Condition Value',
        '150.00 MYR',
        'Shows the computed monetary amount for the condition line.',
        priceRules,
        'Changing the rate, basis or quantity can recalculate this value. A statistical condition may be displayed while contributing differently to the price calculation.',
        'price',
      ],
    ]),
    screen('Item Details → Confirmations', [
      [
        'confirmation-control',
        'Confirmation Control Key',
        'Configured inbound delivery sequence',
        'Defines which types of supplier confirmations are expected and how they are processed.',
        p(
          'Purchasing → Confirmations → Set Up Confirmation Control',
          'Check the confirmation sequence and whether a category is relevant for goods receipt or GR assignment.'
        ),
        'A PO configured for GR assignment can require the corresponding confirmation or inbound delivery for the goods receipt. Inspect the confirmation status when a direct GR is unavailable.',
        'confirmation',
      ],
      [
        'acknowledgment',
        'Order Acknowledgment Requirement',
        true,
        'Flags that the purchasing team expects the supplier to acknowledge the order.',
        fieldSelection,
        'The buyer can follow up on a missing acknowledgment. Check the confirmation control key separately to determine whether the receipt needs a confirmation reference.',
        'confirmation',
      ],
    ]),
    screen('Item Details → Texts', [
      [
        'item-text',
        'Item Text',
        'Deliver to receiving bay 2',
        'Records instructions or description associated with the item.',
        p(
          'Purchasing → Purchase Order → Texts for Purchase Orders',
          'Text types and copying rules govern which texts are available and proposed from reference data. Output configuration controls which text is sent.'
        ),
        'A text may be visible in the PO yet absent from the supplier output if the output form does not use that text type.',
      ],
    ]),
  ]);

  book('ME51N ME52N ME53N', 'Purchase requisition', 'Purchasing', 'pr sourcing layout', [
    screen('Header', [
      [
        'doc-type',
        'Document Type',
        'NB',
        'Identifies the requisition process and controls applicable document rules.',
        p(
          'Purchasing → Purchase Requisition → Define Document Types',
          'Check assigned number ranges, field selection and allowed item categories. Classic release settings should be checked separately.'
        ),
        'A requisition of another type may have different item requirements and may follow a different approval path.',
      ],
    ]),
    screen('Item Overview', [
      [
        'material',
        'Material',
        'MAT-100',
        'Specifies the item requested from purchasing.',
        prSelection,
        'A material can bring plant and purchasing data into the requisition. An allowed free-text requisition needs enough item data to support a purchase order.',
        'free',
      ],
      [
        'short-text',
        'Short Text',
        'Office supplies',
        'Provides the buyer with a readable item description.',
        prSelection,
        'Text can carry into the resulting PO. Review it before releasing the requisition for purchasing.',
      ],
      [
        'quantity',
        'Quantity',
        '100 EA',
        'Defines how much is requested.',
        prSelection,
        'Only the relevant remaining requirement should be converted to a PO. Check quantities on existing references before ordering again.',
      ],
      [
        'delivery-date',
        'Delivery Date',
        '10 Dec 2026',
        'Specifies when the requested goods or service should be available.',
        prSelection,
        'A changed date can change which source list lines or agreements are valid for the requirement.',
        'sourceList',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Identifies the plant requesting or receiving the item.',
        p(
          'Enterprise Structure and plant purchasing data',
          'Check the plant, its assignments and the material’s maintained organizational levels.'
        ),
        'Changing plant can cause a different source to be proposed or require material extension.',
        'org sourcing',
      ],
      [
        'group',
        'Purchasing Group',
        '001',
        'Identifies the buyer or group assigned to handle this request.',
        p(
          'Purchasing → Create Purchasing Groups',
          'The group is configured centrally and can be proposed from purchasing master data.'
        ),
        'Purchasing groups can use their requisition worklists to identify items assigned to them.',
      ],
      [
        'account-category',
        'Account Assignment Category',
        'K · Cost Center',
        'Defines what kind of object should bear the purchase cost.',
        p(ome9, 'Check required fields for the category and compatibility with the item category.'),
        'When the buyer creates a PO with reference, check the account assignment copied from the requisition before changing it.',
        'acct copygr',
      ],
      [
        'tracking-number',
        'Requirement Tracking Number',
        'IT-REQ-042',
        'Carries an internal reference that helps identify several items for the same requirement.',
        prSelection,
        'Purchasing reports can use the tracking number to find related requests and orders where the reference was carried forward.',
      ],
    ]),
    screen('Item Details → Source of Supply', [
      [
        'desired-vendor',
        'Desired Vendor',
        '300100',
        'Records the requester’s suggested supplier.',
        sourceData,
        'Review the assigned source before PO creation. A preferred vendor suggestion can differ from the eventual assigned supplier.',
      ],
      [
        'fixed-vendor',
        'Fixed Vendor',
        '300120',
        'Identifies the vendor intended as the assigned source for this requisition item.',
        sourceData,
        'A valid fixed source can be used for PO conversion. Purchasing organization data and purchasing blocks can still affect processing.',
      ],
      [
        'info-record',
        'Purchasing Info Record',
        '5300000021',
        'Points to a vendor/material source record and purchasing data.',
        infoData,
        'A valid info record may supply conditions or units in the PO. Check the effective validity period.',
        'info',
      ],
      [
        'outline-agreement',
        'Outline Agreement / Item',
        '4600000123 / 10',
        'Identifies a contract or scheduling agreement item as the source.',
        sourceData,
        'A buyer can create a follow-on document with the relevant agreement reference where the source and item permit it.',
      ],
    ]),
    screen('Item Details → Account Assignment', [
      [
        'cost-center',
        'Cost Center',
        'CC-IT',
        'Identifies the department bearing a cost center assigned request.',
        p(
          ome9 + ' · CO master data',
          'OME9 controls field requirements. The usable cost centers depend on master data and validity.'
        ),
        'The cost center can carry to the resulting PO. Check it before the purchase creates a commitment or later posts the expense.',
        'acct',
      ],
      [
        'gl',
        'G/L Account',
        '610000',
        'Identifies the account relevant to the requested expense or other applicable posting.',
        p(
          ome9 + ' · Automatic account determination and FI field status',
          'Check which field entries the category requires and whether FI accepts the proposed G/L together with those entries.'
        ),
        'An incompatible G/L can trigger ME 045 in the requisition or PO.',
        'acctstatus',
      ],
    ]),
  ]);

  book('MIGO', 'Goods movement', 'Inventory Management', 'gr move', [
    screen('Transaction Controls', [
      [
        'action',
        'Action',
        'Goods Receipt',
        'Selects whether you are entering a receipt, issue, transfer, reversal or another supported action.',
        p(
          'Inventory Management → Settings for Enjoy Transactions',
          'Available actions depend on reference context and user authorization. Movement controls apply to the action you choose.'
        ),
        'A reversal with reference can copy the original document items. A new GR requires the correct reference and movement context.',
      ],
      [
        'reference',
        'Reference Document',
        'Purchase Order',
        'Selects the document type and key used to load goods movement lines.',
        p(
          'Inventory Management → Goods Receipt / Movement Types',
          'The permitted movement depends on the reference selected. PO status and confirmation rules may also determine which items can be received.'
        ),
        'If the PO needs inbound delivery assignment, use the required confirmation reference where applicable.',
        'confirmation',
      ],
      [
        'movement-type',
        'Movement Type',
        '101',
        'Identifies the goods movement and controls the kind of quantity or value update.',
        movement,
        'A 101 receipt and a release from GR blocked stock serve different purposes. Check the configured reversal and allowed stock categories before posting.',
        'move',
      ],
    ]),
    screen('Header → General', [
      [
        'document-date',
        'Document Date',
        '30 Nov 2026',
        'Records the date of the source business document.',
        p(
          'Document input and defaults',
          'Check defaults proposed at entry or by reference. FI/MM period validation uses the posting date.'
        ),
        'If the document arrived earlier than it was entered, the two dates can differ. Verify Posting Date before posting into a period.',
      ],
      [
        'posting-date',
        'Posting Date',
        '30 Nov 2026',
        'Determines the period used for the goods movement and linked accounting, where relevant.',
        p(
          'MM posting period and FI posting periods',
          'The date entered must fall in a period open for the operation. Check both MM and FI when the receipt is valuated.'
        ),
        'A closed period can stop the GR even though the PO and quantity are valid.',
      ],
      [
        'delivery-note',
        'Delivery Note',
        'DN-260031',
        'Records the supplier’s reference for the shipment.',
        p(
          'MIGO field selection and user defaults',
          'Available or required input can vary with action and movement type. The supplier shipment provides the number.'
        ),
        'The reference can help receivers and invoice clerks match an actual shipment to the receipt.',
        'griv',
      ],
    ]),
    screen('Item Details → Quantity', [
      [
        'receipt-qty',
        'Quantity in Unit of Entry',
        '96',
        'Records how much physically moved for this posting.',
        p(
          'PO tolerance settings and unit conversions',
          'Check the adopted unit of entry, PO overdelivery limit and any completion settings.'
        ),
        'Receiving 96 of 100 may complete an item if a 5% underdelivery tolerance and automatic completion apply. A later receipt is still possible unless separate checks block it.',
        'tolerances deliver follow',
      ],
      [
        'receipt-uom',
        'Unit of Entry',
        'BOX',
        'Specifies the unit in which the movement quantity is entered.',
        p(
          'CUNI · Units of measurement / material and PO conversions',
          'Check the conversion between order, entry and base unit in the relevant document and master data.'
        ),
        'A receipt of 2 BOX at 10 EA per BOX updates the stock quantity by 20 EA when that is the applicable ratio.',
        'units',
      ],
    ]),
    screen('Item Details → Where', [
      [
        'plant',
        'Plant',
        '1000',
        'Identifies where the goods movement occurs.',
        movement,
        'For a PO receipt the reference usually supplies the plant. A missing material extension or incompatible movement can block posting.',
      ],
      [
        'storage',
        'Storage Location',
        '0001',
        'Specifies the storage location affected by the goods movement.',
        p(
          'Enterprise Structure → Define Storage Location / OMJJ field selection',
          'Location must belong to the plant. The movement and reference decide whether the field is required, proposed or editable.'
        ),
        'Check MMBE at the plant and storage location after posting. Goods in a different location may be unavailable to the expected process.',
        'stock',
      ],
      [
        'stock-type',
        'Stock Type',
        'Quality inspection',
        'Identifies the stock bucket being received or transferred in the applicable movement.',
        p(
          'Inventory Management and Quality Management material settings',
          'The movement type and active inspection settings influence which stock type is allowed or proposed.'
        ),
        'Inspection stock normally needs the appropriate release or transfer before it is available as unrestricted-use stock.',
        'move stock',
      ],
      [
        'movement-reason',
        'Reason for Movement',
        'Vendor return',
        'Records a structured reason for the movement when the scenario uses one.',
        p(
          'Inventory Management → Movement Types → reasons',
          'Reason codes and whether the field is required depend on the movement setup.'
        ),
        'A required reason can prevent the movement from posting until the receiver selects a valid reason.',
      ],
    ]),
    screen('Item Details → Batch', [
      [
        'batch',
        'Batch',
        'B261130',
        'Identifies the lot affected by this material movement.',
        p(
          'Logistics - General → Batch Management',
          'Check whether the material is batch managed, the batch level and whether a batch may be created or must already exist.'
        ),
        'The posted quantity is tracked under the selected batch. Check stock by batch before an issue or a return.',
      ],
      [
        'expiry',
        'Shelf Life Expiration Date',
        '30 Nov 2027',
        'Records the expiration or best-before date used in shelf-life checks.',
        p(
          'Inventory Management → Goods Receipt → Set Expiration Date Check',
          'Check the plant and movement settings, material minimum remaining shelf life and date entry requirements.'
        ),
        'An active shelf-life check can reject a delivery whose remaining life is too short.',
      ],
    ]),
    screen('Item Details → Purchase Order Data', [
      [
        'delivery-completed',
        'Delivery Completed',
        true,
        'Lets the GR set or update the delivery completion status of the referenced PO item.',
        p(
          omcd + ' · ' + omcq,
          'OMCD governs the automatic proposal for the plant. The follow-on message check is a separate posting control.'
        ),
        'After posting, check the PO Delivery tab. A later partial receipt can still be possible or can be blocked by M7 433 when the configured check is active.',
        'deliver follow tolerances',
      ],
    ]),
  ]);

  book(
    'MIRO MIR7 MIR4',
    'Supplier invoice',
    'Invoice Verification',
    'invoice invoiceHead invoiceTol',
    [
      screen('Transaction Controls', [
        [
          'transaction',
          'Transaction',
          'Invoice',
          'Determines whether the document is an invoice, credit memo, subsequent debit or subsequent credit.',
          p(
            'Logistics Invoice Verification → Incoming Invoice',
            'FI document types and allowed processing depend on the invoice process. Check the choice before entering quantities and values.'
          ),
          'A subsequent debit adjusts value for the relevant item without treating it as a normal new invoiced quantity. A credit memo follows different quantity/value logic.',
        ],
        [
          'ref-category',
          'Reference Category',
          'Purchase Order / Scheduling Agreement',
          'Chooses which business document is used to find items for matching.',
          p(
            'Logistics Invoice Verification and PO invoice indicators',
            'Available references depend on the process and invoice indicators, such as GR-based IV.'
          ),
          'A PO can be valid but yield no suitable goods receipt lines if GR-based IV applies and an applicable receipt is missing.',
          'griv',
        ],
      ]),
      screen('Header → Basic Data', [
        [
          'invoice-date',
          'Invoice Date',
          '30 Nov 2026',
          'Records the date on the supplier invoice.',
          p(
            'Invoice header and vendor payment settings',
            'Used with other configured logic such as duplicate invoice checks. Actual posting period is controlled by Posting Date.'
          ),
          'Verify Invoice Date and baseline date independently when investigating an unexpected due date.',
          'duplicate',
        ],
        [
          'posting-date',
          'Posting Date',
          '30 Nov 2026',
          'Determines which period receives the invoice posting.',
          p(
            'FI posting period controls and applicable MM period checks',
            'An otherwise valid invoice needs a date in an allowed posting period.'
          ),
          'A closed period can reject posting. Check that the invoice date was not mistaken for the posting date.',
        ],
        [
          'reference',
          'Reference',
          'INV-260031',
          'Stores the external invoice number or relevant supplier reference.',
          p(
            'Logistics Invoice Verification → Set Check for Duplicate Invoices',
            'Check vendor master controls and which comparison criteria are active for the company code.'
          ),
          'Reusing the reference for the same supplier may produce a duplicate warning or error when the other configured criteria also match.',
          'duplicate',
        ],
        [
          'amount',
          'Amount',
          '1,060.00',
          'Records the supplier invoice gross amount for comparison with lines and tax.',
          p(
            'Company code tax calculation and invoice tolerances',
            'Tax and tolerance settings affect how SAP evaluates the difference between amount and item totals.'
          ),
          'Check tax and item lines if the balance is not zero before posting. Any allowed variance treatment is controlled separately.',
        ],
        [
          'currency',
          'Currency',
          'MYR',
          'Defines the invoice currency.',
          p(
            'FI exchange rates and purchase order currency rules',
            'Check the currency pair, conversion date, any fixed PO rate and manual entry rights.'
          ),
          'Using another currency can produce a different local-currency amount or an exchange-rate variance.',
        ],
        [
          'calculate-tax',
          'Calculate Tax',
          true,
          'Requests SAP to calculate tax from the applicable invoice item data.',
          p(
            'FI tax procedure and tax code',
            'The selected code and country tax procedure determine the amount SAP calculates.'
          ),
          'If the supplier tax differs, verify the code and tax base before accepting the invoice balance.',
        ],
        [
          'balance',
          'Balance',
          '0.00',
          'Shows the remaining difference between the entered header amount and invoice components.',
          p(
            omr6,
            'Company code tolerance settings can allow certain small differences to be posted according to configured rules.'
          ),
          'A significant unexplained difference can prevent posting. A balanced invoice can still be blocked for payment due to item variance.',
        ],
      ]),
      screen('Header → Payment', [
        [
          'terms',
          'Terms of Payment',
          '0001',
          'Stores the due-date and cash-discount rules applied to the invoice.',
          p(
            'FI → Maintain Terms of Payment',
            'The code is configured in FI. Check the PO and vendor’s terms for the invoice proposal.'
          ),
          'Changing the term can move the due date or discount date. The actual date calculation also uses the baseline date.',
        ],
        [
          'baseline',
          'Baseline Date',
          '30 Nov 2026',
          'Provides the starting date for payment term calculations.',
          p(
            'FI → Maintain Terms of Payment',
            'The payment term controls the baseline proposal and its calculation rules.'
          ),
          'Two invoices with the same term can have different due dates when their baseline dates differ.',
        ],
        [
          'payment-block',
          'Payment Block',
          'Configured block reason',
          'Marks an invoice for exclusion from normal payment until the block is resolved.',
          p(
            omr6 + ' · FI payment block settings',
            'An invoice can be blocked manually or through invoice verification variance checks. Check the reason before release.'
          ),
          'The accounting document can already exist while payment remains blocked. Review the blocking reason in MRBR for logistics invoice blocks.',
          'invoiceTol',
        ],
      ]),
      screen('Item Overview', [
        [
          'purchase-order',
          'Purchase Order / Item',
          '4500000123 / 10',
          'Identifies which PO item is being invoiced.',
          p(
            'PO item and reference rules',
            'Check Invoice Receipt, GR-based IV, and whether the item or receipt qualifies for matching.'
          ),
          'An incorrect item reference can compare the invoice against the wrong order quantity or price.',
          'griv',
        ],
        [
          'invoice-qty',
          'Quantity',
          '96 EA',
          'Records the billed quantity for the selected item.',
          invoiceTolerance,
          'A quantity difference can block the invoice for payment when tolerance key DQ applies. Check receipts, prior invoices and the selected reference.',
          'griv',
        ],
        [
          'invoice-price',
          'Item Amount',
          '960.00',
          'Records the value billed for the selected item before tax, as applicable.',
          invoiceTolerance,
          'A price difference can cause a payment block when tolerance key PP applies. Verify the PO price unit, currency and billed quantity before tracing the variance.',
        ],
        [
          'tax-code',
          'Tax Code',
          'Example input tax code',
          'Defines how tax is calculated for the invoice item.',
          p(
            'FI → Tax on Sales/Purchases',
            'The country tax procedure and maintained tax code drive the calculation. Check the proposed value from the PO.'
          ),
          'A code change can alter recoverable tax and the invoice balance. Validate the tax treatment against the supplier document.',
        ],
        [
          'final-invoice',
          'Final Invoice',
          true,
          'Indicates that this PO item is not expected to receive more invoices.',
          p(
            'ECC LOG_MMFI_P2P · Messages M8 705 / M8 707',
            'Check whether the follow-on check is active and how the relevant messages are classified.'
          ),
          'The flag can clear the remaining commitment. A subsequent partial invoice can still be entered unless the active follow-on check blocks it.',
          'final follow',
        ],
      ]),
    ]
  );

  book(
    'MM01 MM02 MM03',
    'Material master',
    'Master Data',
    'material sector valuation priceControl',
    [
      screen('Initial Screen', [
        [
          'material',
          'Material',
          'MAT-100',
          'Identifies the material to create, extend, change or display.',
          p(
            'Material Master → Basic Settings → Material Types → Define Number Ranges',
            'Check the number range assigned to the material type and whether external or internal numbering applies.'
          ),
          'An existing number is used to extend the same material to another organizational level. A new number creates a separate master record.',
        ],
        [
          'industry',
          'Industry Sector',
          'Mechanical engineering',
          'Applies industry-specific defaults and field references at creation.',
          p(
            'Logistics - General → Material Master → Field Selection / Industry Sector',
            'Industry field references combine with other material field attributes.'
          ),
          'Two materials of the same type can present different fields when another industry reference applies.',
          'sector',
        ],
        [
          'material-type',
          'Material Type',
          'ROH · Raw materials',
          'Controls the way a material is maintained and how stock or value is updated for the configured valuation area.',
          p(
            'OMS2 · Define Attributes of Material Types',
            'Check views, allowed settings, default price control and quantity/value updating. Account category reference also constrains allowed valuation classes.'
          ),
          'A material type with quantity updating but no value updating can carry stock quantity without inventory value. The purchasing and account assignment data still need to fit the business case.',
          'valuation',
        ],
        [
          'views',
          'Select View(s)',
          'Purchasing, Accounting 1',
          'Chooses which data groups will be maintained or displayed.',
          p(
            'OMS2 · Material type user departments and screen sequence',
            'Available views depend on material type, screen sequence and user authorization.'
          ),
          'A material can exist while its required Purchasing or Accounting view is missing at a given plant or valuation area. Extend the relevant view to use it there.',
        ],
      ]),
      screen('Basic Data 1', [
        [
          'description',
          'Material Description',
          'Packing carton',
          'Provides language-dependent descriptive text for the material.',
          materialFields,
          'A purchasing document can use a description in the relevant language. Check what the document copied if the master description later changes.',
        ],
        [
          'base-unit',
          'Base Unit of Measure',
          'EA',
          'Defines the standard unit used to manage and display material stock.',
          p(
            'CUNI · Units of Measurement / ' + materialFields.setting,
            'Configured units and material unit conversions govern valid entries.'
          ),
          'A receipt in an alternative unit is converted to the base unit. Changing base unit can face stock and open-document restrictions.',
          'units',
        ],
        [
          'material-group',
          'Material Group',
          'PACK',
          'Classifies the material for purchasing and reporting.',
          materialFields,
          'Purchasing can use the material group for filtering or defaults. Review the actual valuation class when checking an account proposal for a coded item.',
          'valuation',
        ],
      ]),
      screen('Purchasing', [
        [
          'group',
          'Purchasing Group',
          '001',
          'Identifies the buyer or purchasing group for the material at the plant.',
          p(
            'Purchasing → Create Purchasing Groups',
            'The group code is configured centrally and assigned in material purchasing data.'
          ),
          'Purchasing proposals or documents may pick up this group where the process uses material defaults.',
        ],
        [
          'value-key',
          'Purchasing Value Key',
          '001',
          'Provides purchasing defaults such as delivery tolerances.',
          p(
            'Purchasing → Material Master → Define Purchasing Value Keys',
            'The assigned key supplies defaults. A vendor-specific purchasing info record can have a different tolerance.'
          ),
          'On an existing PO, check the actual item tolerance. Changes to master data are not a substitute for reviewing the PO value.',
          'tolerances',
        ],
        [
          'source-list',
          'Source List Requirement',
          true,
          'Makes source list maintenance relevant to purchasing for this material and plant.',
          p(
            'Purchasing → Source List → Define Source List Requirement at Plant Level',
            'Both the plant-wide setting and the material purchasing indicator can make a valid source list necessary.'
          ),
          'If procurement is rejected for missing source determination, verify the validity date and sourcing status in ME01.',
          'sourceList sourcing',
        ],
        [
          'quota-usage',
          'Quota Arrangement Usage',
          'Configured usage key',
          'Tells SAP which procurement processes consider quota arrangements for the material.',
          p(
            'Purchasing → Quota Arrangement → Define Quota Arrangement Usage',
            'The key controls whether documents such as requisitions or planning proposals use quota determination.'
          ),
          'Maintaining MEQ1 alone does not guarantee automatic selection. Check that the process is included in the usage key.',
          'quota sourcing',
        ],
      ]),
      screen('MRP 1 / MRP 2', [
        [
          'mrp-type',
          'MRP Type',
          'PD',
          'Defines the material’s planning procedure.',
          p(
            'Production → Material Requirements Planning → Master Data → Check MRP Types',
            'The configured type controls whether and how requirements planning is performed.'
          ),
          'Changing the type can cause SAP to plan by a different procedure or skip planning for the material.',
        ],
        [
          'lot-sizing',
          'Lot-Sizing Procedure',
          'EX · Lot-for-lot',
          'Controls how SAP groups requirements into proposed quantities.',
          p(
            'Production → Material Requirements Planning → Planning → Lot-Size Calculation',
            'Check the selected procedure and additional quantity settings such as minimum lot size and rounding.'
          ),
          'Demand for 60 can produce a proposal for a different quantity when lot-size or rounding rules apply.',
        ],
        [
          'procurement-type',
          'Procurement Type',
          'F · External procurement',
          'Defines whether the material is produced in-house, procured externally or may use either.',
          p(
            'OMS2 · Material type procurement settings / MRP master data',
            'Check whether the material type and any special procurement key support the selected process.'
          ),
          'External procurement can produce a purchase requisition or another procurement proposal depending on the planning settings.',
        ],
        [
          'planned-time',
          'Planned Delivery Time',
          '7 days',
          'Plans the time required to procure the material externally.',
          p(
            'Material and source master data',
            'The planning source and purchasing data determine which lead time is used in a specific scenario.'
          ),
          'A larger lead time can move the planned ordering date earlier. Verify the source and planning result when dates differ.',
        ],
      ]),
      screen('Accounting 1', [
        [
          'valuation-class',
          'Valuation Class',
          '3000',
          'Groups materials for automatic G/L account determination.',
          p(
            'OMSK · Define Valuation Classes / OBYC · Configure Automatic Postings',
            'The account category reference constrains the classes available for the material type. Account determination reads the configured combination for the posting.'
          ),
          'Two stock materials can post to different accounts when their valuation classes map to different entries. Existing stock or documents can restrict changing the class.',
          'obyc',
        ],
        [
          'price-control',
          'Price Control',
          'S · Standard price',
          'Chooses standard price (S) or moving average price (V) valuation.',
          p(
            'OMS2 · Material type default price control',
            'Verify the default and whether changes are allowed. Valuation and Material Ledger settings can add constraints.'
          ),
          'Under S, differences generally post to price differences. Under V, eligible differences can adjust inventory value and moving average price, subject to stock and posting rules.',
          'priceControl',
        ],
        [
          'standard',
          'Standard Price',
          '10.00',
          'Stores the standard inventory valuation price for price control S.',
          p(
            'Material valuation and costing',
            'Check price control, price unit and how the standard price is released or changed.'
          ),
          'A different procurement price does not automatically replace the standard valuation price. Review the difference posted by the actual goods movement or invoice.',
        ],
        [
          'moving',
          'Moving Average Price',
          '10.40',
          'Displays the moving average price used under price control V.',
          p(
            'Material valuation and price control V',
            'Valuated receipts, invoice differences and stock coverage can influence this price under the applicable rules.'
          ),
          'A high-priced GR can increase the moving average. Check stock and prior value before comparing the new price.',
          'priceControl',
        ],
        [
          'price-unit',
          'Price Unit',
          '100 EA',
          'Specifies how many base units the material valuation price represents.',
          p(
            'Material Accounting view and unit settings',
            'The value is part of the valuation record. Read it with the selected price and base unit.'
          ),
          'A standard price of MYR 100 for 100 EA represents MYR 1 per EA in this example.',
        ],
      ]),
    ]
  );

  book('ME11 ME12 ME13', 'Purchasing info record', 'Master Data', 'info price units', [
    screen('Initial Screen', [
      [
        'vendor',
        'Vendor',
        '300100',
        'Identifies the supplier whose purchasing data this record describes.',
        p(
          'Vendor purchasing master and purchasing organization',
          'The vendor and organizational data define the applicable purchasing context.'
        ),
        'A different supplier creates or selects a different material purchasing relationship.',
      ],
      [
        'material',
        'Material',
        'MAT-100',
        'Identifies the material associated with the supplier data.',
        infoData,
        'Choose the correct material when finding the source or price. Free-text procurement uses a different master-data scenario.',
      ],
      [
        'org',
        'Purchasing Organization',
        '1000',
        'Sets the organization whose purchasing data applies.',
        infoData,
        'A PO in another purchasing organization can receive different data or find no relevant record.',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Allows plant-specific purchasing data when maintained at plant level.',
        infoData,
        'Compare the plant-specific record with the purchasing-organization record when a PO default differs from the expected value.',
      ],
      [
        'category',
        'Info Category',
        'Standard',
        'Distinguishes standard, subcontracting, consignment or pipeline source data.',
        infoData,
        'A record maintained in the wrong category may not supply the expected price for the PO process.',
        'item',
      ],
    ]),
    screen('Purchasing Organization Data', [
      [
        'lead',
        'Planned Delivery Time',
        '7 days',
        'Stores the supplier-specific planned lead time.',
        infoData,
        'A selected purchasing source can propose a lead time different from the material master value. Review the resulting dates.',
      ],
      [
        'standard-qty',
        'Standard Quantity',
        '100 EA',
        'Is the usual order quantity for this supplier/material relationship.',
        infoData,
        'Check the condition scale basis and actual order quantity before assuming the quote shown for the standard quantity will apply.',
      ],
      [
        'gr-based-iv',
        'GR-Based Invoice Verification',
        true,
        'Can propose receipt-based matching for orders using this source.',
        infoData,
        'Inspect the final checkbox on the PO. If active, the goods receipt becomes the matching basis in MIRO.',
        'griv',
      ],
    ]),
    screen('Conditions', [
      [
        'validity',
        'Condition Validity Period',
        '01 Nov–31 Dec 2026',
        'Sets the dates when a purchasing condition can be found.',
        priceRules,
        'An order priced outside the validity period can find a different price. Check the pricing date used in the PO.',
      ],
      [
        'rate',
        'Amount / Rate',
        '125.00 MYR',
        'Defines the condition price or rate for the validity record.',
        priceRules,
        'The effective PO amount can differ when scales, conversion or competing valid conditions apply.',
      ],
    ]),
  ]);

  book('ME01 ME03', 'Source list', 'Source Determination', 'sourceList sourcing', [
    screen('Initial Screen', [
      [
        'material',
        'Material',
        'MAT-100',
        'Selects the material whose allowed purchasing sources are maintained.',
        sourceData,
        'The entry is relevant to requests for the same material when the source selection checks the list.',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Selects the plant to which the source list applies.',
        sourceData,
        'A source list line for one receiving plant does not supply an entry for a different plant.',
      ],
    ]),
    screen('Overview', [
      [
        'from',
        'Valid From',
        '01 Nov 2026',
        'Sets the start of the source list line’s validity.',
        sourceData,
        'A requirement dated before this line begins can use a different line or have no valid source.',
      ],
      [
        'to',
        'Valid To',
        '31 Dec 2026',
        'Sets when the source entry stops being valid.',
        sourceData,
        'If automatic source determination stops after year end, check for a new valid line or extend the appropriate source record.',
      ],
      [
        'vendor',
        'Vendor',
        '300100',
        'Names the external source allowed by this line.',
        sourceData,
        'The selected vendor must still have appropriate purchasing data for the process.',
      ],
      [
        'agreement',
        'Agreement / Item',
        '4600000123 / 10',
        'Names a source using an outline agreement item.',
        sourceData,
        'Check both source list dates and the agreement validity before converting the requisition.',
      ],
      [
        'fixed',
        'Fixed Source',
        true,
        'Marks the preferred fixed source for the validity interval.',
        sourceData,
        'When the source list determines the source, a valid fixed entry can take precedence among candidates. Check quota usage and all overlapping entries when the result differs.',
      ],
      [
        'blocked',
        'Blocked Source',
        false,
        'Blocks this source for the validity interval in the source list.',
        sourceData,
        'If a vendor is excluded, inspect this flag and master-data purchasing blocks independently.',
      ],
      [
        'mrp',
        'MRP Indicator',
        '1',
        'Controls how MRP considers the source list line.',
        sourceData,
        'When an active MRP source is required, review this indicator as well as the dates and the source document.',
      ],
    ]),
  ]);

  book('MEQ1 MEQ3', 'Quota arrangement', 'Source Determination', 'quota quotaEntry sourcing', [
    screen('Initial Screen', [
      [
        'material',
        'Material',
        'MAT-100',
        'Selects the material whose requirements can be distributed by quota.',
        sourceData,
        'The quota applies where the material and plant match and the procurement process is enabled by the usage key.',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Selects the plant for the quota arrangement.',
        sourceData,
        'Different plants can use different suppliers and proportions for the same material.',
      ],
    ]),
    screen('Validity and Items', [
      [
        'valid-to',
        'Valid To',
        '31 Dec 2026',
        'Sets the end date for the quota period.',
        sourceData,
        'After the period expires, the next applicable arrangement or another sourcing rule determines the source.',
      ],
      [
        'procurement',
        'Procurement Type',
        'F · External',
        'Distinguishes external and internal procurement sources.',
        sourceData,
        'The procurement type must fit the source details and process, such as vendor procurement or supply from a plant.',
      ],
      [
        'vendor',
        'Vendor',
        '300100',
        'Names an external supplier used in the quota arrangement.',
        sourceData,
        'A quota candidate can still be unsuitable due to date, master data or procurement constraints.',
      ],
      [
        'quota',
        'Quota',
        '40',
        'Provides the weight used to determine the quota rating.',
        p(
          'Material master → Quota Arrangement Usage / quota item',
          'The maintained weights are used in the rating calculation for applicable documents.'
        ),
        'A higher quota weight normally lowers the rating for the same allocated and base quantities. The lowest eligible rating gets the next allocation under standard rating logic.',
      ],
      [
        'allocated',
        'Quota-Allocated Quantity',
        '80 EA',
        'Shows the quantity already allocated to this source through the applicable process.',
        p(
          'Quota Arrangement Usage',
          'The usage key determines which document activity updates the allocated quantity.'
        ),
        'More allocated quantity can increase the source rating and make another eligible supplier the next choice.',
      ],
      [
        'base',
        'Quota Base Quantity',
        '20 EA',
        'Adds a starting quantity to the rating calculation.',
        sourceData,
        'With allocated 80, base 20 and quota 40, the rating is (80 + 20) ÷ 40 = 2.5. A base quantity can adjust ranking when introducing a new source.',
      ],
    ]),
  ]);

  book('ML81N', 'Service entry sheet', 'Purchasing', 'service acceptance', [
    screen('Entry Sheet → Header', [
      [
        'po',
        'Purchase Order / Item',
        '4500000123 / 10',
        'Links the service entry sheet to the ordered service item.',
        p(
          'Purchasing → External Services Management / PO item data',
          'The PO service specification and purchasing rules determine which services and limits are applicable.'
        ),
        'If the wrong PO item is selected, the accepted service can be recorded against the wrong contract or limit.',
      ],
      [
        'text',
        'Short Text',
        'November maintenance',
        'Provides a readable label for the services recorded.',
        p(
          'Service entry sheet screen and document data',
          'The text is entered for the sheet. The PO, printed form or workflow may use a separate text field.'
        ),
        'A clear short text helps the approver and invoice clerk distinguish sheets for different service periods.',
      ],
      [
        'reference',
        'External Number',
        'SES-VENDOR-014',
        'Stores an external reference such as the supplier’s work confirmation.',
        p(
          'Service entry sheet screen and document data',
          'The value comes from the service provider or entry process. Review local input rules for whether it is required.'
        ),
        'Use the reference to find the external evidence when comparing the sheet to the supplier invoice.',
      ],
    ]),
    screen('Services and Acceptance', [
      [
        'service',
        'Service',
        'Equipment maintenance',
        'Identifies the activity that was performed.',
        p(
          'PO service specification, service master and limit settings',
          'The PO defines which planned services can be adopted and whether unplanned services are allowed within the applicable limits.'
        ),
        'A service outside the planned lines may be accepted only when the allowed unplanned service rules and limits permit it.',
      ],
      [
        'quantity',
        'Quantity',
        '4 H',
        'Records the amount of service actually delivered.',
        p(
          'PO service line tolerances and limits',
          'Check the ordered quantity, remaining service quantities and applicable limit checks.'
        ),
        'Entering a larger amount can cause a tolerance or value error at entry or acceptance.',
      ],
      [
        'accept',
        'Acceptance',
        true,
        'Confirms that the recorded services were performed and accepted.',
        p(
          'External Services Management → Release Procedure for Service Entry Sheets',
          'Check the approval or release process, authorizations and the service and PO settings.'
        ),
        'A saved but unaccepted sheet may still be awaiting approval. Check acceptance and the resulting PO history before processing the invoice.',
      ],
    ]),
  ]);

  book('MMBE', 'Stock overview', 'Reporting', 'stock move', [
    screen('Selection Screen', [
      [
        'material',
        'Material',
        'MAT-100',
        'Selects the material to look up in stock.',
        report,
        'Use the same material and unit of measure as the movement document when reconciling quantities.',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Restricts the stock query to a plant.',
        report,
        'A movement to another plant will not appear inside this plant’s stock totals.',
      ],
      [
        'location',
        'Storage Location',
        '0001',
        'Filters stock by storage location when applicable.',
        report,
        'If stock is missing from this location, broaden the filter to find where the receipt posted.',
      ],
      [
        'batch',
        'Batch',
        'B261130',
        'Restricts or identifies the batch level for a batch-managed material.',
        p(
          'Batch Management and report selection',
          'Check how the material is batch managed and which batch or organizational levels are relevant to the query.'
        ),
        'The same material can have quantities in several batches and stock types. Review the specific batch before issuing or returning goods.',
      ],
    ]),
    screen('Stock Overview Results', [
      [
        'unrestricted',
        'Unrestricted Use',
        '96 EA',
        'Shows the quantity in unrestricted-use stock.',
        display,
        'If the GR went into inspection or blocked stock, check those columns before concluding the receipt is missing.',
      ],
      [
        'quality',
        'Quality Inspection',
        '4 EA',
        'Shows the quantity recorded as quality inspection stock.',
        display,
        'An applicable usage decision or stock transfer can move it to another stock category. Check inspection status before posting an unrestricted issue.',
      ],
      [
        'blocked',
        'Blocked Stock',
        '0 EA',
        'Shows the material’s blocked stock category.',
        display,
        'Review the individual movement and stock category. Blocked stock and the separate goods-receipt-blocked process have different posting behavior.',
      ],
    ]),
  ]);

  book('OBYC', 'Automatic account determination', 'Configuration', 'obyc valuation priceControl', [
    screen('Configure Automatic Postings', [
      [
        'transaction',
        'Transaction / Event Key',
        'GBB',
        'Identifies the type of accounting line for the MM posting or account proposal.',
        p(
          'OBYC · Configure Automatic Postings',
          'Examples include BSX for inventory, WRX for GR/IR clearing, and GBB for an offsetting posting. Review the rules active for the key.'
        ),
        'A single valuated movement can produce several lines using different keys. Inspect the actual error key before adding or changing a G/L entry.',
      ],
      [
        'chart',
        'Chart of Accounts',
        'INT',
        'Selects the account chart that contains the G/L accounts referenced by the rule.',
        p(
          'Enterprise Structure / FI chart assignment',
          'The relevant company code determines its chart of accounts.'
        ),
        'A G/L can exist for one chart and be unavailable for another company code’s posting context.',
      ],
      [
        'group',
        'Valuation Grouping Code',
        '0001',
        'Lets valuation areas share account determination entries where the applicable rule uses it.',
        p(
          'Valuation and Account Assignment → Account Determination → Group Together Valuation Areas',
          'Check the valuation area assignment and the OBYC rule for the transaction.'
        ),
        'A new plant can fail a movement when its grouping code has no matching entry for the applicable rule.',
      ],
      [
        'modifier',
        'General Modification',
        'VBR',
        'Distinguishes posting purposes within transaction keys that use a modifier.',
        p(
          'OMJJ movement account grouping / OME9 account modification',
          'Identify the scenario first. A goods movement and a purchase order account proposal can derive the relevant modifier differently.'
        ),
        'VBR commonly relates to consumption. If the runtime message shows a different modifier, troubleshoot the actual combination.',
        'acctgl',
      ],
      [
        'class',
        'Valuation Class',
        '3000',
        'Identifies the valuation account group used where the rule requires one.',
        p(
          'OMSK valuation classes / OBYC rules',
          'Check the material valuation class, or the material-group fallback for applicable free-text PO proposals.'
        ),
        'Unexpected or missing valuation class can change which G/L is proposed. This should be checked in the actual organizational and posting context.',
        'acctgl',
      ],
      [
        'gl',
        'G/L Account',
        '610000',
        'Stores the account SAP proposes or posts to for the matching rule.',
        p(
          'OBYC · Configure Automatic Postings / FI G/L master',
          'The account must exist for the relevant chart and be usable in the company code. Check the active account determination dimensions.'
        ),
        'A populated mapping can still fail if the G/L master is blocked or its required field status conflicts with the posting.',
        'acctstatus',
      ],
    ]),
  ]);

  book('OMJJ', 'Movement type configuration', 'Configuration', 'move omjj', [
    screen('Movement Type', [
      [
        'movement',
        'Movement Type',
        '101',
        'Selects the movement whose controls you want to inspect.',
        p(
          'OMJJ · Inventory Management → Movement Types',
          'Review the type, its update control, allowed context and movement variants before changing settings.'
        ),
        'The same material can update different stocks or accounts depending on the movement and reference.',
      ],
      [
        'reversal',
        'Reversal / Follow-On Movement',
        '102',
        'Identifies the corresponding configured reversal or follow-on movement where relevant.',
        movement,
        'Cancelling a 101 receipt with reference typically proposes its reversal. Check the original document and movement type before posting.',
      ],
      [
        'fields',
        'Field Selection',
        'Storage location',
        'Controls whether selected entry fields are available or required in a movement scenario.',
        p(
          'OMJJ · Field Selection / MIGO field settings',
          'Inspect both movement-specific selection and the applicable transaction context.'
        ),
        'A field can be required for one movement and proposed, optional or unavailable for another.',
      ],
      [
        'account',
        'Account Grouping',
        'Configured account modifier',
        'Helps determine the account modifier for relevant movement and posting combinations.',
        p(
          'OMJJ · Account Grouping / OBYC',
          'Read movement, special stock and other relevant controls to trace the transaction and modifier combination.'
        ),
        'A missing OBYC entry for the derived combination can block a valuated movement even when the quantity and reference are valid.',
        'obyc',
      ],
      [
        'reason',
        'Reasons for Movement',
        'Configured return reason',
        'Maintains selectable reason codes for the movement type.',
        movement,
        'A required reason must be supplied before the goods movement can post.',
      ],
    ]),
  ]);

  const agreement = p(
    'Purchasing → Outline Agreements → Document Types and Field Selection',
    'Document type and field selection control the entry. Review the actual agreement, its validity and referenced items before creating a follow-on document.'
  );
  book('ME31K ME32K ME33K', 'Purchasing contract', 'Purchasing', 'contract price', [
    screen('Initial Screen', [
      [
        'vendor',
        'Vendor',
        '300100',
        'Identifies the supplier for the contract.',
        agreement,
        'A PO release against the contract refers to this supplier. Check source assignment if a requisition selects another supplier.',
      ],
      [
        'type',
        'Agreement Type',
        'MK · Quantity contract',
        'Identifies the contract type, such as a quantity or value agreement.',
        agreement,
        'The type determines whether purchasing monitors releases against a quantity target or a value target.',
      ],
      [
        'organization',
        'Purchasing Organization',
        '1000',
        'Sets which purchasing organization owns the agreement.',
        p(
          'Enterprise Structure → Assignment → Materials Management',
          'Check the purchasing organization and any reference purchasing organization setup used for shared conditions.'
        ),
        'A buyer working under another purchasing organization may need a separately valid source or reference setup.',
        'org',
      ],
    ]),
    screen('Header → Validity', [
      [
        'start',
        'Validity Start',
        '01 Nov 2026',
        'Specifies the first date covered by the agreement.',
        agreement,
        'A release before that date may be rejected or warned on, depending on the applicable purchasing checks.',
      ],
      [
        'end',
        'Validity End',
        '31 Dec 2026',
        'Specifies the last date covered by the agreement.',
        agreement,
        'When the agreement expires, check sourcing and the relevant validity message before creating another release.',
      ],
      [
        'target-value',
        'Target Value',
        '50,000.00 MYR',
        'Sets the amount agreed for a value contract.',
        agreement,
        'Compare release value with the target. The applicable checks and message attributes determine whether the buyer can continue.',
      ],
    ]),
    screen('Item Overview', [
      [
        'material',
        'Material',
        'MAT-100',
        'Identifies the material for a contract item when the agreement uses one.',
        agreement,
        'A release that refers to a coded contract item inherits the item context. Material-group contracts can work differently.',
      ],
      [
        'target-quantity',
        'Target Quantity',
        '1,000 EA',
        'Sets the agreed quantity for a quantity contract item.',
        agreement,
        'Inspect the released quantity before expecting further call-offs within the target.',
      ],
      [
        'net-price',
        'Net Price',
        '12.50 MYR',
        'Shows the contract item price used for eligible release orders.',
        priceRules,
        'Check validity, unit, scales and price redetermination when a release uses a different value.',
      ],
    ]),
  ]);

  book('ME31L ME32L ME33L', 'Scheduling agreement', 'Purchasing', 'scheduling zones', [
    screen('Initial Screen', [
      [
        'agreement-type',
        'Agreement Type',
        'LPA · With release documentation',
        'Selects the agreement process, including whether releases are documented in the applicable standard type.',
        agreement,
        'For a type with release documentation, maintaining schedule lines and issuing the supplier release are separate steps.',
      ],
      [
        'vendor',
        'Vendor',
        '300100',
        'Identifies the supplier for the scheduled deliveries.',
        agreement,
        'Check that the supplier and purchasing organization are correct before maintaining future quantities.',
      ],
    ]),
    screen('Header and Items', [
      [
        'validity',
        'Validity End',
        '31 Dec 2026',
        'Specifies how long the agreement remains in force.',
        agreement,
        'Check validity when adding schedule lines for a later delivery date.',
      ],
      [
        'target',
        'Target Quantity',
        '1,000 EA',
        'Records the agreement’s overall quantity for the item.',
        agreement,
        'Actual receipt expectations come from dated schedule quantities. Inspect delivery schedules if only the target has been maintained.',
      ],
      [
        'firm-zone',
        'Firm Zone',
        '14 days',
        'Defines a near-term period in which scheduling quantities are treated as firm.',
        p(
          'Purchasing → Scheduling Agreements → Releases and Planning Controls',
          'Check firm-zone days, trade-off zone and the relevant planning or release settings.'
        ),
        'A planning change inside the firm horizon can be constrained by the settings and by commitments already sent to the supplier.',
      ],
    ]),
  ]);

  book('ME38', 'Agreement delivery schedule', 'Purchasing', 'scheduling zones', [
    screen('Schedule Lines', [
      [
        'agreement',
        'Scheduling Agreement / Item',
        '5500000123 / 10',
        'Selects the agreement item that receives delivery schedules.',
        agreement,
        'A new schedule line affects the referenced item. Verify the plant and agreement validity first.',
      ],
      [
        'date',
        'Delivery Date',
        '10 Dec 2026',
        'Specifies when a schedule line should be delivered.',
        agreement,
        'Changing a date can move receipt expectations and affect a release. Check the firm zone and the last release sent.',
      ],
      [
        'quantity',
        'Scheduled Quantity',
        '60 EA',
        'Specifies the amount expected for the dated line.',
        agreement,
        'Maintain separate lines for split deliveries. Where release documentation applies, check the supplier release after changing the schedule.',
      ],
    ]),
  ]);

  const physical = p(
    'Inventory Management and Physical Inventory → Physical Inventory',
    'Check plant and storage location setup, inventory method and any applicable posting or counting rules.'
  );
  book('MI01 MI02 MI03', 'Physical inventory document', 'Inventory Management', 'physical', [
    screen('Header', [
      [
        'plant',
        'Plant',
        '1000',
        'Identifies the inventory location at plant level.',
        physical,
        'The same material can have inventory documents in different plants. Select the correct scope before counting.',
      ],
      [
        'storage',
        'Storage Location',
        '0001',
        'Identifies the storage location to count.',
        physical,
        'Only stock in this location is counted by the listed items. Count a separate location under its appropriate document.',
      ],
      [
        'planned-count',
        'Planned Count Date',
        '30 Nov 2026',
        'Records when the count is planned.',
        physical,
        'Use the planned date to organize the count and confirm the actual count date when recording results.',
      ],
      [
        'posting-block',
        'Posting Block',
        true,
        'Blocks relevant goods movements for stock covered by the physical inventory document while the block is active.',
        physical,
        'A goods movement can be rejected during the count. Check the inventory document and the status of its items before trying again.',
      ],
      [
        'freeze-book',
        'Freeze Book Inventory',
        true,
        'Retains the book balance used for inventory comparison.',
        p(
          'Inventory Management and Physical Inventory → Physical Inventory → Allow Freezing of Book Inventory Balance',
          'Check whether freezing is allowed for the organizational scope and whether the indicator was set at the relevant time.'
        ),
        'Subsequent movements can be handled differently from a posting block. Verify the frozen comparison balance before treating it as the current stock.',
      ],
    ]),
    screen('Item Overview', [
      [
        'material',
        'Material',
        'MAT-100',
        'Lists the material that is to be physically counted.',
        physical,
        'Check the stock type and batch before recording or interpreting a difference.',
      ],
      [
        'batch',
        'Batch',
        'B261130',
        'Identifies the batch stock to be counted for a batch-managed material.',
        physical,
        'Counting the right total under the wrong batch can still create discrepancies by batch.',
      ],
      [
        'stock-type',
        'Stock Type',
        'Unrestricted use',
        'Identifies the stock category included in the count.',
        physical,
        'Unrestricted, inspection and blocked quantities are distinct stock categories. Compare the physical count to the corresponding book quantity.',
      ],
    ]),
  ]);

  book('MI04 MI05 MI06', 'Physical inventory count', 'Inventory Management', 'physical zero', [
    screen('Header', [
      [
        'document',
        'Physical Inventory Document / Fiscal Year',
        '1000000123 / 2026',
        'Selects the inventory document whose count is being recorded.',
        physical,
        'A valid count attaches to this document and its listed items. Check document year and location before entering results.',
      ],
      [
        'date',
        'Count Date',
        '30 Nov 2026',
        'Records the actual date of the count.',
        physical,
        'The count date is relevant when checking the intervening movements and inventory difference calculation.',
      ],
    ]),
    screen('Count Entry', [
      [
        'quantity',
        'Counted Quantity',
        '96 EA',
        'Records the quantity physically counted for the item.',
        physical,
        'The difference is calculated against the relevant book quantity. Verify the entry unit and batch before posting a difference.',
        'piDiff',
      ],
      [
        'zero',
        'Zero Count',
        true,
        'Explicitly records that no stock was physically found for an item.',
        physical,
        'Select Zero Count when none were found. SAP can then treat the line as counted rather than waiting for a count entry.',
        'zero',
      ],
    ]),
  ]);

  book('MI07', 'Inventory differences', 'Inventory Management', 'physical piDiff', [
    screen('Posting Differences', [
      [
        'document',
        'Physical Inventory Document / Fiscal Year',
        '1000000123 / 2026',
        'Identifies the counted document whose differences will be posted.',
        physical,
        'Check whether the count is complete and whether a recount is needed before posting.',
      ],
      [
        'posting-date',
        'Posting Date',
        '30 Nov 2026',
        'Determines the period in which inventory differences are posted.',
        p(
          'MM and FI posting period controls',
          'The relevant period must be open and compatible with the inventory document rules.'
        ),
        'A closed period can prevent the adjustment even though the count is complete.',
      ],
      [
        'difference',
        'Difference Quantity',
        '−4 EA',
        'Shows the difference between count and book quantity.',
        p(
          'Physical Inventory → Define Tolerances for Physical Inventory Differences',
          'Check relevant user tolerance limits and the book quantity used for comparison.'
        ),
        'Posting creates the relevant stock adjustment and, for valuated stock, the corresponding accounting impact. A tolerance error can require review or a different authorized user.',
      ],
    ]),
  ]);

  book('MRBR', 'Release blocked invoices', 'Invoice Verification', 'releaseInvoice invoiceTol', [
    screen('Selection', [
      [
        'company',
        'Company Code',
        '1000',
        'Selects the company code whose blocked invoices will be examined.',
        report,
        'Verify that the invoice belongs to the selected company code and that you are authorized to release it.',
      ],
      [
        'vendor',
        'Vendor',
        '300100',
        'Restricts the selection to the invoice supplier.',
        report,
        'If a blocked invoice is missing, compare the actual invoicing party and the selection criteria.',
      ],
      [
        'release',
        'Release Procedure',
        'Release manually',
        'Chooses how the selected invoices are evaluated for release.',
        p(
          omr6,
          'The original invoice variance limits and the current data matter when automatic release checks are used.'
        ),
        'A later GR can eliminate a quantity block under applicable checks. A manual release should be assessed against the blocking reason.',
      ],
    ]),
    screen('Results', [
      [
        'reason',
        'Blocking Reason',
        'Quantity variance',
        'Shows what caused the invoice item to be held from payment.',
        p(
          omr6,
          'Check which tolerance was exceeded and review the PO, receipt and invoice quantities or prices.'
        ),
        'Releasing the invoice removes the applicable payment hold. Check for other FI blocks before assuming the next payment run will include it.',
      ],
    ]),
  ]);

  book('ME2N', 'Purchasing documents by number', 'Reporting', 'lists po', [
    screen('Selection Screen', [
      [
        'number',
        'Purchasing Document',
        '4500000123',
        'Selects purchase orders by purchasing document number.',
        report,
        'If a known PO is missing, check additional filters and the selection parameter before assuming the order was removed.',
      ],
      [
        'parameter',
        'Selection Parameter',
        'Open goods receipts',
        'Applies a purchasing status rule when choosing documents for the list.',
        p(
          'Purchasing → Reporting → Maintain Purchasing Lists → Selection Parameters',
          'The parameter defines which statuses qualify for the list. Check the configured rule behind the code used by your system.'
        ),
        'A PO item marked Delivery Completed can disappear from an open-receipt view even though another receipt is technically possible under standard rules.',
        'deliver',
      ],
      [
        'scope',
        'Scope of List',
        'ALV',
        'Chooses the report’s output scope and presentation.',
        p(
          'Purchasing → Reporting → Maintain Purchasing Lists → Scope of List',
          'The scope influences how the list formats or includes information. An ALV layout can further configure columns.'
        ),
        'The underlying purchasing document can be unchanged when a different list layout displays fewer columns.',
      ],
    ]),
  ]);

  book('OME9', 'Account assignment categories', 'Configuration', 'acct acctstatus copygr', [
    screen('Maintain Account Assignment Categories', [
      [
        'category',
        'Account Assignment Category',
        'K · Cost Center',
        'Selects the purchasing account assignment rule being maintained.',
        p(
          ome9,
          'Review field selection, account modification, consumption and receipt indicators for the category.'
        ),
        'New purchasing items using this category follow the applicable setup. Values copied from existing reference items need separate verification.',
      ],
      [
        'modifier',
        'Account Modification',
        'VBR',
        'Supplies the modifier used for relevant G/L proposals.',
        p(
          ome9 + ' · OBYC',
          'Check the resulting GBB proposal with the relevant valuation class and accounting context.'
        ),
        'Changing a modifier can change the proposed G/L for eligible new procurement items. Inspect the actual PO before assuming an existing account changed.',
        'acctgl',
      ],
      [
        'gr-nonval',
        'GR Non-Valuated',
        true,
        'Provides the account-category proposal for the valuation of applicable goods receipts.',
        p(
          ome9,
          'Check the default maintained for the category and the effective indicator on the PO. A requisition reference may supply a different copied indicator.'
        ),
        'For a standard cost center item with the indicator selected, the expense posts at invoice receipt instead of at the non-valuated GR.',
        'acctgr',
      ],
      [
        'cost-center',
        'Cost Center Field Status',
        'Required',
        'Controls whether the cost center is requested or suppressed for this purchasing account category.',
        p(
          ome9 + ' · FI G/L field status',
          'The category’s screen requirements must be compatible with the G/L field status used for the posting.'
        ),
        'A required field on one side and a suppressed field on the other can trigger an incompatibility message.',
        'acctstatus',
      ],
    ]),
  ]);

  book('OMCD', 'Automatic delivery completion', 'Configuration', 'tolerances deliver follow', [
    screen('Set Delivery Completed Indicator', [
      [
        'plant',
        'Plant',
        '1000',
        'Identifies the receiving plant to which automatic completion applies.',
        p(omcd, 'Check the setting for the actual receiving plant on the PO item.'),
        'Receiving the same quantity at different plants can propose different completion statuses.',
      ],
      [
        'completion',
        'Delivery Completed',
        true,
        'Activates the automatic completion proposal at GR for quantities within the applicable tolerance.',
        p(
          omcd,
          'The PO item supplies the effective underdelivery and overdelivery tolerances. Follow-on posting controls are maintained separately.'
        ),
        'With 100 ordered and 5% underdelivery allowed, a receipt of 96 may close the PO item. Review OMCQ and the ECC follow-on check if additional partial receipts should be blocked.',
      ],
    ]),
  ]);

  book('OMCQ', 'Inventory Management messages', 'Configuration', 'follow tolerances', [
    screen('Define Attributes of System Messages', [
      [
        'number',
        'Message Class / Number',
        'M7 433',
        'Identifies the goods movement message whose severity is being configured.',
        p(
          omcq,
          'For M7 433, verify the ECC release and whether the follow-on check is active. The message setting determines severity where the message is issued.'
        ),
        'When the check issues M7 433 as an error, the subsequent partial GR for a delivery-completed PO item is blocked.',
      ],
      [
        'severity',
        'Message Category',
        'E · Error',
        'Defines the response when the selected customizable message is raised.',
        p(
          omcq,
          'Check the severity available for the message and the active message configuration used by the posting context.'
        ),
        'A warning can allow the posting to proceed after review. An error prevents posting when the underlying check raises it.',
      ],
    ]),
  ]);

  book('OMR6', 'Invoice verification tolerance limits', 'Configuration', 'invoiceTol invoice', [
    screen('Set Tolerance Limits', [
      [
        'company',
        'Company Code',
        '1000',
        'Specifies whose invoice verification tolerances are being maintained.',
        invoiceTolerance,
        'Different company codes can evaluate the same variance differently.',
      ],
      [
        'key',
        'Tolerance Key',
        'PP · Price variance',
        'Specifies which type of variance SAP is evaluating.',
        invoiceTolerance,
        'PP can be used for price variance and DQ for quantity variance. Inspect the applicable key when an invoice posts with a payment block.',
      ],
      [
        'absolute',
        'Absolute Limit',
        '25.00',
        'Defines an amount threshold where the selected tolerance key supports it.',
        invoiceTolerance,
        'Changing the threshold can change whether a variance passes the applicable check. Review both absolute and percentage limits.',
      ],
      [
        'percentage',
        'Percentage Limit',
        '5.0%',
        'Defines a relative threshold when applicable to the selected key.',
        invoiceTolerance,
        'A difference with the same absolute amount can produce a different percentage when the comparable invoice or PO value changes.',
      ],
    ]),
  ]);

  book('MB51', 'Material document list', 'Reporting', 'materialDocs gr move', [
    screen('Selection → Item Data', [
      [
        'material',
        'Material',
        'MAT-100',
        'Filters posted material documents by material.',
        report,
        'If a receipt is missing, compare the material on the posted document with the material you selected.',
      ],
      [
        'plant',
        'Plant',
        '1000',
        'Filters posted movements by plant.',
        report,
        'Filter supplying and receiving plants separately when tracing a stock transfer.',
      ],
      [
        'location',
        'Storage Location',
        '0001',
        'Filters documents by the storage location recorded on the movement.',
        report,
        'A movement to another location can be absent even though the material exists in the plant.',
      ],
      [
        'movement',
        'Movement Type',
        '101, 102',
        'Includes only the selected types of goods movement.',
        p(
          'Report selection / OMJJ movement definitions',
          'OMJJ defines the meaning of the movement. MB51 filters posted records using the codes you select.'
        ),
        'Include both receipt and reversal types when reconciling the net quantity. A list filtered to 101 can omit cancellations.',
      ],
    ]),
    screen('Selection → Header Data', [
      [
        'posting-date',
        'Posting Date',
        '01–30 Nov 2026',
        'Restricts the list by the date on which movements were posted.',
        report,
        'Document date and posting date can differ. A late-entered receipt can fall outside a report date range.',
      ],
      [
        'reference',
        'Reference',
        'DN-260031',
        'Filters by the reference recorded on material document headers.',
        report,
        'Check the original header value if a vendor delivery note search returns no results.',
      ],
    ]),
  ]);

  book('MR8M', 'Cancel an invoice document', 'Invoice Verification', 'reverseInvoice invoice', [
    screen('Cancel Invoice Document', [
      [
        'invoice',
        'Invoice Document',
        '5100000123',
        'Identifies the logistics invoice verification document to cancel.',
        p(
          'Logistics Invoice Verification and FI document status',
          'Use the MM invoice document key. Check subsequent documents and whether FI clearing needs to be resolved.'
        ),
        'The cancellation reverses the original MM invoice posting and updates the relevant history. Re-enter a corrected invoice separately if needed.',
      ],
      [
        'year',
        'Fiscal Year',
        '2026',
        'Completes the key for the invoice document selected for cancellation.',
        p(
          'Company code fiscal year setup',
          'Use the fiscal year of the original invoice document.'
        ),
        'An incorrect year can point to another document or leave the key unresolved.',
      ],
      [
        'reason',
        'Reversal Reason',
        'Reversal in current period',
        'Records why the document is being cancelled and the applicable reversal rule.',
        p(
          'FI → Define Reasons for Reversal',
          'The selected reason can govern whether a different posting date is permitted.'
        ),
        'If the original period is closed, check the available reason and authorized posting date before cancelling.',
      ],
      [
        'posting-date',
        'Posting Date',
        '30 Nov 2026',
        'Determines when the reversal enters accounting.',
        p(
          'FI posting period settings and reversal reason',
          'The effective date must satisfy the open-period and reversal reason rules.'
        ),
        'An invalid posting date can stop the cancellation even with the correct invoice and year.',
      ],
    ]),
  ]);

  root.WorkHubMmScreenFieldsData = Object.freeze({ groups, sources });
})(globalThis);
