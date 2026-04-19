# Databricks Genie API Documentation (from HAR Analysis)
## Complete Integration Guide for Power BI

Based on analysis of actual Databricks Genie network traffic, this document provides the exact API structure, authentication, and data formats needed to integrate Genie into Power BI.

---

## API DISCOVERY SUMMARY

### Base URLs
- **Workspace**: `https://dbc-f88d29ce-4aa2.cloud.databricks.com`
- **Genie UI Path**: `/genie/rooms/{room_id}/chats/{conversation_id}`

### Key Endpoints Discovered

1. **Query Results Retrieval**
   ```
   GET /ajax-api/2.0/data-rooms/{room_id}/query-result/{statement_id}
   ```

2. **Session Management**
   ```
   POST /auth/session/refresh
   GET  /auth/session/info
   ```

3. **Health Check**
   ```
   GET /api/2.0/popproxy/health
   ```

---

## DETAILED API SPECIFICATIONS

### 1. Get Query Results

**Endpoint**
```
GET /ajax-api/2.0/data-rooms/{room_id}/query-result/{statement_id}
```

**Path Parameters**
- `room_id`: Genie space/room identifier (e.g., `01f114a5c69716cbadb1b46f75e29fd7`)
- `statement_id`: Specific query execution ID (e.g., `01f13ba7-0a04-1172-9370-237f9f1bb299`)

**Query Parameters**
- `conversation_id`: Current conversation/chat ID
- `message_id`: Specific message ID in the conversation
- `statement_id_signature`: JWT signature for statement authorization

**Required Headers**
```http
Content-Type: application/json
x-csrf-token: {csrf_token_from_session}
x-databricks-org-id: {organization_id}
x-databricks-self: true
Referer: https://{workspace}.cloud.databricks.com/genie/rooms/{room_id}/chats/{conversation_id}
```

**Response Structure**
```json
{
  "statement_response": {
    "statement_id": "01f13ba7-0a04-1172-9370-237f9f1bb299",
    "status": {
      "state": "SUCCEEDED"
    },
    "manifest": {
      "format": "PROTOBUF_ARRAY",
      "schema": {
        "column_count": 4,
        "columns": [
          {
            "name": "Person",
            "type_text": "STRING",
            "type_name": "STRING",
            "position": 0
          },
          {
            "name": "Year",
            "type_text": "INT",
            "type_name": "INT",
            "position": 1
          },
          {
            "name": "Month",
            "type_text": "TIMESTAMP",
            "type_name": "TIMESTAMP",
            "position": 2
          },
          {
            "name": "Sales",
            "type_text": "DECIMAL(38,17)",
            "type_name": "DECIMAL",
            "position": 3,
            "type_precision": 38,
            "type_scale": 17
          }
        ]
      },
      "total_chunk_count": 1,
      "chunks": [
        {
          "chunk_index": 0,
          "row_offset": 0,
          "row_count": 192,
          "byte_count": 9560
        }
      ],
      "total_row_count": 192,
      "total_byte_count": 9560,
      "truncated": false
    },
    "result": {
      "chunk_index": 0,
      "row_offset": 0,
      "row_count": 192,
      "data_typed_array": [
        {
          "values": [
            {"str": "Anna Andreadi"},
            {"str": "2014"},
            {"str": "2014-01-01T00:00:00.000Z"},
            {"str": "2938.72300000000010000"}
          ]
        },
        {
          "values": [
            {"str": "Anna Andreadi"},
            {"str": "2014"},
            {"str": "2014-02-01T00:00:00.000Z"},
            {"str": "1057.95599999999997600"}
          ]
        }
        // ... more rows
      ]
    }
  },
  "statement_id_signature": "eyJraWQiOiJsd0ZjUFEiLCJhbGciOiJFUzI1NiJ9..."
}
```

---

### 2. Session Management

**Get Session Info**
```
GET /auth/session/info
```

**Response**
```json
{
  "secsSinceIssuedAt": 187,
  "accountId": "da88518e-0211-47a0-bb7a-124ca43c3020",
  "sessionId": "ea003ae5-1a0d-4bdf-95b4-95a02be8efe1",
  "csrfToken": "3fbff995-f9a2-4448-b5e5-6c9f950b1feb",
  "userId": 1708089719911841
}
```

**Refresh Session**
```
POST /auth/session/refresh
```

**Usage**: Call this endpoint periodically to maintain active session

---

## AUTHENTICATION ARCHITECTURE

### Authentication Flow

```
1. User authenticates to Databricks (SSO/username+password)
   ↓
2. Databricks creates session with session ID and CSRF token
   ↓
3. Session info stored in cookies (HttpOnly)
   ↓
4. Each API request includes:
   - x-csrf-token header
   - x-databricks-org-id header
   - Session cookies (automatic via browser)
   ↓
5. Session refreshed via POST /auth/session/refresh
```

### Key Authentication Components

1. **CSRF Token**
   - Purpose: Prevent cross-site request forgery
   - Retrieved from: `GET /auth/session/info`
   - Used in: `x-csrf-token` header on all requests

2. **Organization ID**
   - Purpose: Multi-tenant identification
   - Example: `7474646467214591`
   - Used in: `x-databricks-org-id` header

3. **Session Cookies**
   - Managed by browser
   - HttpOnly (not accessible via JavaScript)
   - Automatic inclusion in same-origin requests

4. **Statement ID Signature**
   - JWT token authorizing access to specific query results
   - Format: Base64-encoded JWT
   - Contains: statement_id, expiration, audience

---

## DATA STRUCTURE PARSING

### Converting Genie Response to Power BI Format

```javascript
function parseGenieResponse(genieData) {
    const statement = genieData.statement_response;
    const schema = statement.manifest.schema;
    const rows = statement.result.data_typed_array;
    
    // Build Power BI table structure
    const powerBIData = {
        columns: schema.columns.map(col => ({
            name: col.name,
            type: mapDatabricksTypeToPowerBI(col.type_name),
            precision: col.type_precision,
            scale: col.type_scale
        })),
        rows: rows.map(row => {
            const rowData = {};
            row.values.forEach((value, index) => {
                const colName = schema.columns[index].name;
                const colType = schema.columns[index].type_name;
                rowData[colName] = parseValue(value.str, colType);
            });
            return rowData;
        }),
        totalRowCount: statement.manifest.total_row_count,
        truncated: statement.manifest.truncated
    };
    
    return powerBIData;
}

function mapDatabricksTypeToPowerBI(databricksType) {
    const typeMapping = {
        'STRING': 'Text',
        'INT': 'Int64',
        'BIGINT': 'Int64',
        'DECIMAL': 'Decimal',
        'DOUBLE': 'Double',
        'FLOAT': 'Double',
        'BOOLEAN': 'Boolean',
        'DATE': 'Date',
        'TIMESTAMP': 'DateTime',
        'BINARY': 'Binary'
    };
    return typeMapping[databricksType] || 'Text';
}

function parseValue(stringValue, databricksType) {
    if (!stringValue) return null;
    
    switch(databricksType) {
        case 'INT':
        case 'BIGINT':
            return parseInt(stringValue, 10);
        
        case 'DECIMAL':
        case 'DOUBLE':
        case 'FLOAT':
            return parseFloat(stringValue);
        
        case 'BOOLEAN':
            return stringValue.toLowerCase() === 'true';
        
        case 'DATE':
        case 'TIMESTAMP':
            return new Date(stringValue);
        
        default:
            return stringValue;
    }
}
```

---

## POWER BI INTEGRATION STRATEGIES

### Strategy 1: REST API Connector (Recommended)

Use Power BI's built-in REST API connector to call Databricks Genie API directly.

**Power Query M Code**
```m
let
    // Configuration
    WorkspaceUrl = "https://dbc-f88d29ce-4aa2.cloud.databricks.com",
    RoomId = "01f114a5c69716cbadb1b46f75e29fd7",
    StatementId = "01f13ba7-0a04-1172-9370-237f9f1bb299",
    ConversationId = "01f13b8793c919128780e53a4792c199",
    MessageId = "01f13ba705e019498167da8245bbe717",
    StatementSignature = "eyJraWQiOiJsd0ZjUFEi...",
    
    // Get session info first
    SessionUrl = WorkspaceUrl & "/auth/session/info",
    SessionResponse = Json.Document(Web.Contents(SessionUrl)),
    CsrfToken = SessionResponse[csrfToken],
    OrgId = Text.From(SessionResponse[userId]), // This might need adjustment
    
    // Build query result URL
    QueryUrl = WorkspaceUrl & "/ajax-api/2.0/data-rooms/" & RoomId & 
               "/query-result/" & StatementId & 
               "?conversation_id=" & ConversationId & 
               "&message_id=" & MessageId & 
               "&statement_id_signature=" & StatementSignature,
    
    // Make API call with auth headers
    QueryResponse = Json.Document(
        Web.Contents(QueryUrl, [
            Headers = [
                #"Content-Type" = "application/json",
                #"x-csrf-token" = CsrfToken,
                #"x-databricks-org-id" = OrgId,
                #"x-databricks-self" = "true"
            ]
        ])
    ),
    
    // Parse response
    Statement = QueryResponse[statement_response],
    Schema = Statement[manifest][schema],
    Columns = Schema[columns],
    DataRows = Statement[result][data_typed_array],
    
    // Convert to Power BI table
    ColumnNames = List.Transform(Columns, each [name]),
    ColumnTypes = List.Transform(Columns, each 
        if [type_name] = "STRING" then type text
        else if [type_name] = "INT" then Int64.Type
        else if [type_name] = "DECIMAL" then type number
        else if [type_name] = "TIMESTAMP" then type datetime
        else type any
    ),
    
    // Build table from rows
    TableData = List.Transform(DataRows, each 
        List.Transform([values], (value) => value[str])
    ),
    
    OutputTable = Table.FromRows(TableData, ColumnNames),
    
    // Apply column types
    TypedTable = Table.TransformColumnTypes(
        OutputTable, 
        List.Zip({ColumnNames, ColumnTypes})
    )
in
    TypedTable
```

**Limitations**
- Requires manual parameter updates for each query
- CSRF token expires and needs refresh
- Session cookies not easily managed in Power Query

---

### Strategy 2: Custom Connector with Authentication

Build a custom Power BI connector that handles Databricks authentication.

**Connector Structure**
```
DatabricksGenie/
├── DatabricksGenie.pq       # Main connector code
├── DatabricksGenie.query.pq # Sample queries
├── DatabricksGenie.mez      # Compiled connector
└── resources/
    └── icon.png
```

**DatabricksGenie.pq (Simplified)**
```m
[DataSource.Kind="DatabricksGenie"]
shared DatabricksGenie.Contents = (
    workspaceUrl as text,
    roomId as text,
    statementId as text
) as table =>
    let
        // Authenticate and get session
        session = DatabricksGenie.GetSession(workspaceUrl),
        
        // Fetch query results
        results = DatabricksGenie.GetQueryResults(
            workspaceUrl, 
            roomId, 
            statementId, 
            session
        ),
        
        // Parse to table
        table = DatabricksGenie.ParseToTable(results)
    in
        table;

// Authentication implementation
DatabricksGenie.GetSession = (workspaceUrl as text) =>
    let
        sessionUrl = workspaceUrl & "/auth/session/info",
        response = Web.Contents(sessionUrl),
        json = Json.Document(response)
    in
        json;

// Query results retrieval
DatabricksGenie.GetQueryResults = (
    workspaceUrl as text, 
    roomId as text, 
    statementId as text,
    session as record
) =>
    let
        // Build URL (conversation_id and message_id would be parameters)
        url = workspaceUrl & "/ajax-api/2.0/data-rooms/" & roomId & 
              "/query-result/" & statementId,
        
        response = Web.Contents(url, [
            Headers = [
                #"Content-Type" = "application/json",
                #"x-csrf-token" = session[csrfToken],
                #"x-databricks-org-id" = Text.From(session[userId])
            ]
        ]),
        
        json = Json.Document(response)
    in
        json;
```

---

### Strategy 3: Azure Function Proxy (Most Robust)

Create an Azure Function that acts as a proxy, handling authentication and token management.

**Architecture**
```
Power BI Desktop/Service
        ↓
    REST API Call
        ↓
Azure Function (Node.js/Python)
    - Manages Databricks session
    - Handles CSRF token refresh
    - Caches authentication
        ↓
    Databricks Genie API
        ↓
    Returns formatted data
        ↓
    Power BI Table
```

**Azure Function Code (Node.js)**
```javascript
// function.json
{
  "bindings": [
    {
      "authLevel": "function",
      "type": "httpTrigger",
      "direction": "in",
      "name": "req",
      "methods": ["get", "post"],
      "route": "genie/{roomId}/{statementId}"
    },
    {
      "type": "http",
      "direction": "out",
      "name": "res"
    }
  ]
}

// index.js
const axios = require('axios');

// Session cache (use Azure Redis in production)
let sessionCache = {
    csrfToken: null,
    sessionId: null,
    orgId: null,
    expiresAt: null
};

module.exports = async function (context, req) {
    const { roomId, statementId } = context.bindingData;
    const { conversationId, messageId, signature } = req.query;
    
    const workspaceUrl = process.env.DATABRICKS_WORKSPACE_URL;
    
    try {
        // Ensure valid session
        await ensureValidSession(workspaceUrl);
        
        // Fetch query results
        const results = await fetchGenieResults(
            workspaceUrl,
            roomId,
            statementId,
            conversationId,
            messageId,
            signature
        );
        
        // Transform to Power BI format
        const powerBIData = transformToPowerBI(results);
        
        context.res = {
            status: 200,
            headers: {
                'Content-Type': 'application/json'
            },
            body: powerBIData
        };
        
    } catch (error) {
        context.log.error('Error fetching Genie data:', error);
        context.res = {
            status: 500,
            body: { error: error.message }
        };
    }
};

async function ensureValidSession(workspaceUrl) {
    // Check if session is still valid
    if (sessionCache.expiresAt && Date.now() < sessionCache.expiresAt) {
        return;
    }
    
    // Get new session
    const sessionUrl = `${workspaceUrl}/auth/session/info`;
    const response = await axios.get(sessionUrl, {
        headers: {
            'Cookie': process.env.DATABRICKS_SESSION_COOKIE
        }
    });
    
    sessionCache.csrfToken = response.data.csrfToken;
    sessionCache.orgId = response.data.userId.toString();
    sessionCache.expiresAt = Date.now() + (3600 * 1000); // 1 hour
}

async function fetchGenieResults(
    workspaceUrl, 
    roomId, 
    statementId, 
    conversationId, 
    messageId, 
    signature
) {
    const url = `${workspaceUrl}/ajax-api/2.0/data-rooms/${roomId}/query-result/${statementId}`;
    
    const response = await axios.get(url, {
        params: {
            conversation_id: conversationId,
            message_id: messageId,
            statement_id_signature: signature
        },
        headers: {
            'Content-Type': 'application/json',
            'x-csrf-token': sessionCache.csrfToken,
            'x-databricks-org-id': sessionCache.orgId,
            'x-databricks-self': 'true',
            'Cookie': process.env.DATABRICKS_SESSION_COOKIE
        }
    });
    
    return response.data;
}

function transformToPowerBI(genieResponse) {
    const statement = genieResponse.statement_response;
    const schema = statement.manifest.schema;
    const rows = statement.result.data_typed_array;
    
    return {
        columns: schema.columns.map(col => ({
            name: col.name,
            dataType: mapDatabricksType(col.type_name)
        })),
        rows: rows.map(row => {
            const rowObj = {};
            row.values.forEach((value, idx) => {
                const colName = schema.columns[idx].name;
                const colType = schema.columns[idx].type_name;
                rowObj[colName] = parseValue(value.str, colType);
            });
            return rowObj;
        })
    };
}

function mapDatabricksType(dbType) {
    const typeMap = {
        'STRING': 'String',
        'INT': 'Int64',
        'DECIMAL': 'Decimal',
        'TIMESTAMP': 'DateTime',
        'BOOLEAN': 'Boolean'
    };
    return typeMap[dbType] || 'String';
}

function parseValue(strValue, dbType) {
    if (!strValue) return null;
    
    switch(dbType) {
        case 'INT':
            return parseInt(strValue);
        case 'DECIMAL':
        case 'DOUBLE':
            return parseFloat(strValue);
        case 'BOOLEAN':
            return strValue === 'true';
        case 'TIMESTAMP':
            return strValue; // Power BI will parse as DateTime
        default:
            return strValue;
    }
}
```

**Power BI Connection to Azure Function**
```m
let
    AzureFunctionUrl = "https://your-function.azurewebsites.net/api/genie",
    FunctionKey = "your-function-key",
    
    RoomId = "01f114a5c69716cbadb1b46f75e29fd7",
    StatementId = "01f13ba7-0a04-1172-9370-237f9f1bb299",
    ConversationId = "01f13b8793c919128780e53a4792c199",
    MessageId = "01f13ba705e019498167da8245bbe717",
    Signature = "eyJraWQiOiJsd0ZjUFEi...",
    
    Url = AzureFunctionUrl & "/" & RoomId & "/" & StatementId & 
          "?conversationId=" & ConversationId &
          "&messageId=" & MessageId &
          "&signature=" & Signature &
          "&code=" & FunctionKey,
    
    Response = Json.Document(Web.Contents(Url)),
    
    // Response is already formatted for Power BI
    Columns = Response[columns],
    Rows = Response[rows],
    
    // Build table
    ColumnNames = List.Transform(Columns, each [name]),
    Table = Table.FromRecords(Rows),
    
    // Type the columns
    TypedTable = Table.TransformColumnTypes(
        Table,
        List.Zip({
            ColumnNames,
            List.Transform(Columns, each 
                if [dataType] = "String" then type text
                else if [dataType] = "Int64" then Int64.Type
                else if [dataType] = "Decimal" then type number
                else if [dataType] = "DateTime" then type datetime
                else type any
            )
        })
    )
in
    TypedTable
```

---

## SECURITY CONSIDERATIONS

### Cookie Management
⚠️ **CRITICAL**: Databricks session cookies are HttpOnly and cannot be accessed via JavaScript in iframe

**Solutions**:
1. Use server-side proxy (Azure Function) that maintains session
2. Implement OAuth flow for delegated access
3. Use Databricks Personal Access Tokens (if API supports)

### CORS Configuration
Databricks may block cross-origin requests from Power BI.

**Resolution**:
- Contact Databricks admin to whitelist Power BI domains
- Use Azure Function as same-origin proxy
- Implement server-side integration

### Token Expiration
- CSRF tokens expire after period of inactivity
- Implement automatic refresh via `/auth/session/refresh`
- Cache tokens with expiration tracking

---

## SAMPLE IMPLEMENTATION CHECKLIST

- [ ] Extract workspace URL, room ID, statement ID from Databricks UI
- [ ] Test API calls using Postman/curl with session cookies
- [ ] Implement session refresh mechanism
- [ ] Build data transformation logic (Genie → Power BI format)
- [ ] Create Azure Function proxy (if using Strategy 3)
- [ ] Configure Power BI data source with parameters
- [ ] Test with sample queries
- [ ] Implement error handling and retry logic
- [ ] Set up refresh schedule in Power BI Service
- [ ] Document API parameter extraction process for users

---

## NEXT STEPS

1. **Immediate**: Use the native iframe embedding approach for quick visual integration
2. **Short-term**: Build Azure Function proxy for robust API integration
3. **Long-term**: Create custom Power BI connector for seamless experience

For the iframe approach, refer to the previous "Native Embed" documentation. For API integration, use this HAR analysis as the definitive source of truth.

---

## APPENDIX: Sample API Calls

### Using curl
```bash
# Get session info
curl 'https://dbc-f88d29ce-4aa2.cloud.databricks.com/auth/session/info' \
  -H 'Cookie: your-session-cookies'

# Get query results
curl 'https://dbc-f88d29ce-4aa2.cloud.databricks.com/ajax-api/2.0/data-rooms/01f114a5c69716cbadb1b46f75e29fd7/query-result/01f13ba7-0a04-1172-9370-237f9f1bb299?conversation_id=01f13b8793c919128780e53a4792c199&message_id=01f13ba705e019498167da8245bbe717&statement_id_signature=eyJraWQiOi...' \
  -H 'x-csrf-token: 3fbff995-f9a2-4448-b5e5-6c9f950b1feb' \
  -H 'x-databricks-org-id: 7474646467214591' \
  -H 'Cookie: your-session-cookies'
```

### Using Postman
Import the HAR file directly into Postman for testing all discovered endpoints.

---

**Document Version**: 1.0  
**Based on HAR capture**: 2026-04-19  
**Workspace**: dbc-f88d29ce-4aa2.cloud.databricks.com
