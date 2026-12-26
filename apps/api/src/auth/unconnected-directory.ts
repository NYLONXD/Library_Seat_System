import { ServiceUnavailableException } from '@nestjs/common';
import { UniversityDirectory } from './university-directory.js';

/** Used until the real directory is connected. Gates keep working; only logins are refused. */
export class UnconnectedDirectory extends UniversityDirectory {
  async verify(): Promise<never> {
    throw new ServiceUnavailableException('University logins are not connected yet');
  }
}
