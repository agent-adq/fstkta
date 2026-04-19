- 3 hour time limit
- If it takes me less than 3 hours, use the remaining time to improve the solution
- Solution should be as close to production ready code as possible
  - Consider it an actual product other engineers will work on in the future
- Screen record ENTIRE screen

## TASKS
[x] Code Review: review notification system code and provide
  - issue identification
  - prioritization (Low/Medium/High/Urent)
    [x] Inline comments across repository using // NOTIFICATIONS_REVIEW: <note>
    [x] Comprehensive review in `NOTIFICATIONS_REVIEW.md`
[x] "Mark as read" functionality: implement functionality (backend) so that users can mark notifications as read
  - currently users can view notifications, but not mark as read
[] Respond to a message: write a reply to the below message in `EMAIL_RESPONSE.md`, including
  - how I'd approach the request
  - assumptions
  - tradeoffs
  - questions on requirements - ie, what needs to be in place for a working demo and what can be deprioritized as polish/finish?

  ```
      **From:** Marcus Webb (Senior Product Manager)
      **Sent:** Monday 2:17 AM
      **Subject:** URGENT - Enterprise deal needs multi-tenant by Friday

      Team,

      Just finished an unexpected evening call with a huge enterprise prospect (potential ~$2M ARR!). They're ready to move forward but their legal/compliance team has specific technical requirements:

      - Full multi-tenant architecture with complete data isolation
      - Custom subdomain for each tenant (tenant1.ourapp.com, tenant2.ourapp.com)
      - SSO integration (SAML 2.0)
      - Tenant-specific branding and configuration
      - Role-based access control per tenant
      - Audit logging for all tenant activities

      They want to see a working demo **this Friday** to finalize the deal. This would be transformational for the company.

      Can someone take point on this? Need a plan by EOD tomorrow.

      Thanks,
      Marcus
  ```