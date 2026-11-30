// @ts-nocheck
import { useHistory } from 'react-router-dom';
import { DashboardInsider } from '@/components';
import { ImportView } from '@/containers/Import';

export function EstimatesImport() {
  const history = useHistory();

  const handleCancelBtnClick = () => {
    history.push('/quotes');
  };
  const handleImportSuccess = () => {
    history.push('/quotes');
  };

  return (
    <DashboardInsider name={'import-accounts'}>
      <ImportView
        resource={'sale_estimate'}
        onCancelClick={handleCancelBtnClick}
        onImportSuccess={handleImportSuccess}
      />
    </DashboardInsider>
  );
}
