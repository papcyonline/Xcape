import { Router } from 'express';
const router = Router();

router.get('/', (req, res) => {
    res.json({ message: 'Export functionality coming soon' });
});

export default router;