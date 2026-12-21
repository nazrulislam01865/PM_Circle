import Info from './Info';

type Props = { title: string; description?: string; linkLabel?: string };

// Legacy signed-in feature routes supply a title only. Public simulator previews
// supply their independently managed copy from the public section editor.
export default function ComingSoon({ title, description = 'This module is planned in the PMwaypoint roadmap and is not yet available in this initial community build. The page is reserved for its secure, complete implementation.', linkLabel }: Props) {
    return <Info title={title} description={description} linkLabel={linkLabel}/>;
}
