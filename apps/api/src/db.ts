import { Inject } from '@nestjs/common';
export const POOL = Symbol('POOL');
export const InjectPool = () => Inject(POOL);
