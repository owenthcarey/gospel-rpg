import { test } from '@playwright/test';
import { bakehouseProp, bakehouseProps } from '../helpers/bakehouse-props-browser';

for (const prop of bakehouseProps)
  test(`${prop.target} supports native model options, inspection, pickup and return`, async ({
    page,
    isMobile,
  }, info) => {
    // The whole round (unlock, examine, inspect, take, carry, return, inspect again) took
    // 2.3 minutes for the jug on a hosted phone run, and timed out at three on the last tap
    // of two slower runs.
    test.setTimeout(240_000);
    await bakehouseProp(page, info, prop, isMobile);
  });
