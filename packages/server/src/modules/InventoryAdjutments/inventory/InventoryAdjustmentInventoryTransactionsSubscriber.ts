import { Injectable } from '@nestjs/common';
import {
  IInventoryAdjustmentEventCreatedPayload,
  IInventoryAdjustmentEventPublishedPayload,
} from '../types/InventoryAdjustments.types';
import { IInventoryAdjustmentEventDeletedPayload } from '../types/InventoryAdjustments.types';
import { InventoryAdjustmentInventoryTransactions } from './InventoryAdjustmentInventoryTransactions';
import { events } from '@/common/events/events';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class InventoryAdjustmentInventoryTransactionsSubscriber {
  constructor(
    private readonly inventoryTransactions: InventoryAdjustmentInventoryTransactions,
  ) {}

  /**
   * Writes the stock movements of a quick adjustment created as published.
   * One saved as a draft moves no stock until it is published.
   * @param {IInventoryAdjustmentEventCreatedPayload} payload -
   */
  @OnEvent(events.inventoryAdjustment.onQuickCreated, { suppressErrors: false })
  public async handleWriteInventoryTransactionsOnceQuickCreated({
    inventoryAdjustment,
    trx,
  }: IInventoryAdjustmentEventCreatedPayload) {
    if (!inventoryAdjustment.isPublished) {
      return;
    }
    await this.inventoryTransactions.writeInventoryTransactions(
      inventoryAdjustment,
      false,
      trx,
    );
  }

  /**
   * Writes the stock movements of a draft adjustment once it is published.
   * Publishing locks the adjustment and refuses one already published, so
   * this runs once per adjustment.
   * @param {IInventoryAdjustmentEventPublishedPayload} payload -
   */
  @OnEvent(events.inventoryAdjustment.onPublished, { suppressErrors: false })
  public async handleWriteInventoryTransactionsOncePublished({
    inventoryAdjustment,
    trx,
  }: IInventoryAdjustmentEventPublishedPayload) {
    await this.inventoryTransactions.writeInventoryTransactions(
      inventoryAdjustment,
      false,
      trx,
    );
  }

  /**
   * Handles reverting invetory transactions once the inventory adjustment deleted.
   * @param {IInventoryAdjustmentEventDeletedPayload} payload -
   */
  @OnEvent(events.inventoryAdjustment.onDeleted, { suppressErrors: false })
  public async handleRevertInventoryTransactionsOnceDeleted({
    inventoryAdjustmentId,
    oldInventoryAdjustment,
    trx,
  }: IInventoryAdjustmentEventDeletedPayload) {
    // Can't continue if the inventory adjustment is not published.
    if (!oldInventoryAdjustment.isPublished) {
      return;
    }
    // Reverts the inventory transactions of adjustment transaction.
    await this.inventoryTransactions.revertInventoryTransactions(
      inventoryAdjustmentId,
      trx,
    );
  }
}
