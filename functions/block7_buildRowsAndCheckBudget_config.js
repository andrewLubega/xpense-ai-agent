config = {
  name: 'buildRowsAndCheckBudget',
  description: 'Agentic Expense Tracker step',
  configurationSections: [
    {
      title: 'Inputs and outputs',
      items: [
        { label: 'New transactions', variable: 'txns_input', type: 'text', helpText: 'Type {{newTransactions}}' },
        { label: 'AI categories', variable: 'cats_input', type: 'text', helpText: 'Type {{categorized}}' },
        { label: 'Transactions sheet', variable: 'sheet_input', type: 'text', helpText: 'Type {{sheetData}}' },
        { label: 'Budgets sheet', variable: 'budget_input', type: 'text', helpText: 'Type {{budgetData}}' },
        { label: 'Output variable: sheetRows', variable: 'rows_output', type: 'text', helpText: 'Type sheetRows' },
        { label: 'Output variable: overBudget', variable: 'over_output', type: 'text', helpText: 'Type overBudget' },
        { label: 'Output variable: budgetStatus', variable: 'status_output', type: 'text', helpText: 'Type budgetStatus' },
        { label: 'Output variable: alertSummary', variable: 'alert_output', type: 'text', helpText: 'Type alertSummary' },
      ],
    },
  ],
}
