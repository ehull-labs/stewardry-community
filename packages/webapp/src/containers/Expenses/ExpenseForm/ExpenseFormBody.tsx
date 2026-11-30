import React from 'react';
import { ExpenseFormEntriesActions } from './ExpenseFormEntriesActions';
import { ExpenseFormEntriesField } from './ExpenseFormEntriesField';

export function ExpenseFormBody() {
  return (
    <>
      <ExpenseFormEntriesActions />
      <ExpenseFormEntriesField />
    </>
  );
}
