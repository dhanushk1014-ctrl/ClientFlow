import { sweepTestData } from './data';
export default async function globalTeardown() {
  sweepTestData(); // delete everything the tests created (ZZTEST records only)
}
