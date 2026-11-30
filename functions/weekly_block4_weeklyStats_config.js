config = {
  name: 'weeklyStats',
  description: 'Agentic Expense Tracker step',
  configurationSections: [
    {
      title: 'Inputs and outputs',
      items: [
        { label: 'Transactions sheet', variable: 'sheet_input', type: 'text', helpText: 'Type {{sheetData}}' },
        { label: 'Budgets sheet', variable: 'budget_input', type: 'text', helpText: 'Type {{budgetData}}' },
        { label: 'Output variable: weeklyStats', variable: 'stats_output', type: 'text', helpText: 'Type weeklyStats' },
      ],
    },
  ],
}
