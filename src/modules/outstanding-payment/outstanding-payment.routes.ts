import { Router } from 'express';
import * as paymentsController from '../../../outstanding-payment.controller';
import { authMiddleware } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validation.middleware';
import { paymentPreviewSchema } from './outstanding-payment.validation';

const router = Router();

// All payment routes are protected by the auth middleware
router.use(authMiddleware);

router.get('/outstanding', paymentsController.getOutstandingBalance);
router.get('/outstanding/breakdown', paymentsController.getOutstandingBreakdown);
router.get('/preview', validate(paymentPreviewSchema), paymentsController.getPaymentPreview);

export default router;
