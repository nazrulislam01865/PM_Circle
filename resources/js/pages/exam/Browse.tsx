import catalogDefaults from '@/data/simulator-catalog.json';
import { Head, usePage } from '@inertiajs/react';
import { SimulatorCatalog, SimulatorCatalogProvider } from '@/components/exam/SimulatorCatalog';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import type { RewardPromotionData } from '@/types/reward';

export default function BrowseSimulators({ catalogContent = catalogDefaults }: { catalogContent?: typeof catalogDefaults }) {
    const { rewardPromotion } = usePage<{ rewardPromotion?: RewardPromotionData | null }>().props;
    const promotion = rewardPromotion ?? null;

    return <PublicLayout siteLayout homePrototype guideLayout homeOfferLabel={promotion?.discountLabel} banner={{title: catalogContent.banner.title, description: catalogContent.banner.description, titleId: 'pm-sim-page-title'}}>
        <Head title={`${catalogContent.banner.title} | PMwaypoint`}>
            <meta name="description" content={catalogContent.banner.metaDescription}/>
        </Head>
        <SimulatorCatalogProvider value={catalogContent}><SimulatorCatalog promotion={promotion}/></SimulatorCatalogProvider>
    </PublicLayout>;
}
