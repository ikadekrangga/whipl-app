import { getRequestConfig } from 'next-intl/server';

import messages from '../../../messages/id.json';
import { locale, timeZone } from './config';

export default getRequestConfig(() => ({ locale, messages, timeZone }));
