import * as React from "react";
import { Body, Column, Container, Head, Hr, Html, Img, Link, Preview, Row, Text } from "@react-email/components";

export interface ServiceLetterProps {
  body?: string;
  locale?: "de" | "en";
  contactEmail?: string;
}

export function ServiceLetter({ body = "", locale = "de", contactEmail = "hi@elija.life" }: ServiceLetterProps) {
  const de = locale !== "en";
  return (
    <Html lang={de ? "de" : "en"} dir="ltr">
      <Head />
      <Preview>{body.slice(0, 160)}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Row style={{ marginBottom: "20px" }}>
            <Column style={{ width: "46px" }}><Img src="https://elija.life/elija-logo.png" width="36" height="36" alt="Elija OS" style={{ borderRadius: "8px" }} /></Column>
            <Column style={styles.brand}>Elija OS</Column>
          </Row>
          <Hr style={styles.rule} />
          {body.trim().split(/\n{2,}/).map((paragraph, index) => (
            <Text key={index} style={styles.text}>{paragraph.split("\n").map((line, lineIndex) => <React.Fragment key={lineIndex}>{lineIndex > 0 && <br />}{line}</React.Fragment>)}</Text>
          ))}
          <Text style={styles.signature}>{de ? "Alex · Familie hinter Elija OS" : "Alex · The family behind Elija OS"}</Text>
          <Text style={styles.contact}><Link href={`mailto:${contactEmail}`} style={styles.link}>{contactEmail}</Link> · <Link href="https://elija.life" style={styles.link}>elija.life</Link></Text>
          <Text style={styles.note}>{de ? "Du kannst einfach auf diese Mail antworten. Die Antwort landet direkt bei uns." : "Just reply to this email. Your answer comes straight to us."}</Text>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: { margin: "0", backgroundColor: "#ffffff", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif", color: "#0f172a" },
  container: { maxWidth: "560px", padding: "32px 24px" },
  brand: { fontSize: "17px", fontWeight: 700, color: "#0f172a" },
  rule: { border: "0", borderTop: "2px solid #0088F2", margin: "0 0 28px" },
  text: { margin: "0 0 16px", fontSize: "16px", lineHeight: "1.65", color: "#0f172a" },
  signature: { margin: "28px 0 4px", fontSize: "15px", fontWeight: 600, color: "#0f172a" },
  contact: { margin: "0", fontSize: "14px", color: "#475569" },
  link: { color: "#0077d6", textDecoration: "none" },
  note: { margin: "28px 0 0", fontSize: "13px", lineHeight: "1.5", color: "#64748b" },
};