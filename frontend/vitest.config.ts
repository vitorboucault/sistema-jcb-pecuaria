import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        // Limita a disputa de CPU entre os fluxos de interação no jsdom.
        maxWorkers: 2,
        include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
        clearMocks: true,
        restoreMocks: true,
    },
});
