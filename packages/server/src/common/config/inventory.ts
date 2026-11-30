import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('inventory', () => ({
  scheduleComputeItemCost: configured(
    process.env.INVENTORY_SCHEDULE_COMPUTE_ITEM_COST,
  ),
}));
