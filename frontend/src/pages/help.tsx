import ColumnLayout from '@cloudscape-design/components/column-layout'
import Container from '@cloudscape-design/components/container'
import ContentLayout from '@cloudscape-design/components/content-layout'
import Header from '@cloudscape-design/components/header'
import SpaceBetween from '@cloudscape-design/components/space-between'
import TextContent from '@cloudscape-design/components/text-content'
import { useEffect } from 'react'
import { useLocation } from 'react-router'

import { chapters, topics } from '@/help/topics'

// Keeps a section's heading clear of the sticky top bar when jumped to
const sectionStyle = { scrollMarginTop: 72 }

// Every help topic on one page, in chapter order
export function HelpPage() {
  const { hash } = useLocation()

  // Jump to the topic in the URL, e.g. /admin/help#bulk-add-tokens from the help panel
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
  }, [hash])

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="How to use ShopIdentifyer. Every page also has help of its own: click Info beside a heading."
        >
          User guide
        </Header>
      }
    >
      <title>SYN Shop Admin Interface - User guide</title>
      <SpaceBetween size="xl">
        <Container header={<Header variant="h2">Contents</Header>}>
          <ColumnLayout columns={chapters.length} variant="text-grid">
            {chapters.map((chapter) => (
              <TextContent key={chapter.title}>
                <h4>{chapter.title}</h4>
                <ul>
                  {chapter.topics.map((id) => (
                    <li key={id}>
                      <a href={`#${id}`}>{topics[id].title}</a>
                    </li>
                  ))}
                </ul>
              </TextContent>
            ))}
          </ColumnLayout>
        </Container>

        {chapters.map((chapter) => (
          <SpaceBetween size="m" key={chapter.title}>
            <Header variant="h2">{chapter.title}</Header>
            {chapter.topics.map((id) => (
              <div id={id} key={id} style={sectionStyle}>
                <Container header={<Header variant="h3">{topics[id].title}</Header>}>
                  <TextContent>{topics[id].body}</TextContent>
                </Container>
              </div>
            ))}
          </SpaceBetween>
        ))}
      </SpaceBetween>
    </ContentLayout>
  )
}
