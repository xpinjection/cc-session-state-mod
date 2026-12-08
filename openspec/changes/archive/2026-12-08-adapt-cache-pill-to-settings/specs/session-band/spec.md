# Spec Delta

## ADDED Requirements

### Requirement: Model names
Wherever the band names a model, it SHALL give the family and version, as `Opus 5.5`, when the model's id holds a Claude model, `claude-<family>-<major>[-<minor>]`, a gateway's `claude-<family>-<major>.<minor>` or the older `claude-<major>[-<minor>]-<family>`, whatever prefix, date or suffix surrounds it. Any other id SHALL be shown as given, and one longer than 32 characters as its first 15 and last 16 characters with an ellipsis between.

#### Scenario: Anthropic id
- **WHEN** the band names the model `claude-haiku-5-5`
- **THEN** it reads `Haiku 5.5`

#### Scenario: Window suffix
- **WHEN** the band names the model `claude-opus-5-5[1m]`
- **THEN** it reads `Opus 5.5`

#### Scenario: Bedrock inference profile
- **WHEN** the band names the model `us.anthropic.claude-sonnet-4-5-20250929-v1:0`
- **THEN** it reads `Sonnet 4.5`

#### Scenario: Bedrock model ARN
- **WHEN** the band names the model `arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-opus-4-1-20250805-v1:0`
- **THEN** it reads `Opus 4.1`

#### Scenario: Vertex id
- **WHEN** the band names the model `claude-sonnet-4-5@20250929`
- **THEN** it reads `Sonnet 4.5`

#### Scenario: Gateway id with a dotted version
- **WHEN** the band names the model `anthropic/claude-sonnet-4.5`
- **THEN** it reads `Sonnet 4.5`

#### Scenario: Date with no minor version
- **WHEN** the band names the model `claude-opus-4-20250514`
- **THEN** it reads `Opus 4`

#### Scenario: Older id
- **WHEN** the band names the model `claude-3-5-haiku-20241022`
- **THEN** it reads `Haiku 3.5`

#### Scenario: Other id
- **WHEN** the band names the model `my-deployment`
- **THEN** it reads `my-deployment`

#### Scenario: Long other id
- **WHEN** the band names the model `arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/a1b2c3d4e5f6`
- **THEN** it reads `arn:aws:bedrock…ile/a1b2c3d4e5f6`
