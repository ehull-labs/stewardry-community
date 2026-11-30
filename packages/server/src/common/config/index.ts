import app from './app';
import auth from './auth';
import systemDatabase from './system-database';
import tenantDatabase from './tenant-database';
import signup from './signup';
import gotenberg from './gotenberg';
import plaid from './plaid';
import lemonsqueezy from './lemonsqueezy';
import s3 from './s3';
import openExchange from './open-exchange';
import stripePayment from './stripe-payment';
import signupConfirmation from './signup-confirmation';
import signupRestrictions from './signup-restrictions';
import jwt from './jwt';
import mail from './mail';
import loops from './loops';
import bankfeed from './bankfeed';
import throttle from './throttle';
import cloud from './cloud';
import redis from './redis';
import queue from './queue';
import bullBoard from './bull-board';
import companiesHouse from './companies-house';
import planEntitlements from './plan-entitlements';
import billingService from './billing-service';
import organizationArchive from './organization-archive';

export const config = [
  app,
  auth,
  systemDatabase,
  cloud,
  tenantDatabase,
  signup,
  gotenberg,
  plaid,
  lemonsqueezy,
  s3,
  openExchange,
  stripePayment,
  signupConfirmation,
  signupRestrictions,
  jwt,
  mail,
  loops,
  bankfeed,
  throttle,
  redis,
  queue,
  bullBoard,
  companiesHouse,
  planEntitlements,
  billingService,
  organizationArchive,
];
