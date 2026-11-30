config = {
  name: 'renderEmail',
  description: 'Xpense: builds the HTML report email (donut + budget bars)',
  configurationSections: [
    {
      title: 'Inputs and outputs',
      items: [
        { label: 'Report type', variable: 'report_type', type: 'text', helpText: 'Type daily (Main.flow) or weekly (Weekly Report)' },
        { label: 'Transactions sheet', variable: 'sheet_input', type: 'text', helpText: 'Type {{sheetData}}' },
        { label: 'Rows logged this run', variable: 'new_rows_input', type: 'text', helpText: 'Daily: type {{sheetRows}}. Weekly: leave empty' },
        { label: 'Budgets sheet', variable: 'budget_input', type: 'text', helpText: 'Type {{budgetData}}' },
        { label: 'AI notes', variable: 'notes_input', type: 'text', helpText: 'Type {{alertEmail}} (daily) or {{weeklyReport}} (weekly)' },
        { label: 'Output variable: emailHtml', variable: 'html_output', type: 'text', helpText: 'Type emailHtml' },
      ],
    },
  ],
}
