config = {
  name: 'prepareNewTransactions',
  description: 'Agentic Expense Tracker step',
  configurationSections: [
    {
      title: 'Inputs and outputs',
      items: [
        { label: 'Plaid result', variable: 'plaid_input', type: 'text', helpText: 'Type {{plaidResult}}' },
        { label: 'Transactions sheet', variable: 'sheet_input', type: 'text', helpText: 'Type {{sheetData}}' },
        { label: 'Output variable: newTransactions', variable: 'txns_output', type: 'text', helpText: 'Type newTransactions' },
        { label: 'Output variable: newCount', variable: 'count_output', type: 'text', helpText: 'Type newCount' },
      ],
    },
  ],
}
