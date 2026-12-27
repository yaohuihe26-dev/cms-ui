// 模块配置：新增业务模块时，在这里加一项即可（表单、状态机、API 按钮互相独立）
const MODULES = {
  IT: {
    name: 'IT 设备申请', slaHours: 8,
    states: ['待主管审批', '库管备货', '已发放确认', '已关闭'],
    fields: [
      { key: 'employee', label: '申请员工', required: true },
      { key: 'device', label: '设备类型', type: 'select', options: ['普通笔记本', '高配笔记本', '显示器'], required: true },
      { key: 'office', label: '办公地点', required: true },
      { key: 'date', label: '期望到货日期', type: 'date' },
      { key: 'costCenter', label: '项目成本中心' },
    ],
    apis: [{ name: '查询实时库存', result: '上海仓 12 台，北京仓 5 台' }],
  },
  RF: {
    name: '客户退款审核', slaHours: 4,
    states: ['待自动查单', '金额分流审批', '自动打款', '已关闭'],
    fields: [
      { key: 'orderId', label: '订单号', required: true, pattern: 'ORD-[0-9]+', hint: '格式：ORD-数字' },
      { key: 'level', label: '客户等级', type: 'select', options: ['普通', '银卡', '金卡'] },
      { key: 'amount', label: '退款金额', type: 'number', required: true },
      { key: 'reason', label: '退款原因', type: 'select', options: ['七天无理由', '商品破损', '发错商品'], required: true },
      // showIf：字段显隐联动，仅当“退款原因 = 商品破损”时显示并必填
      { key: 'photo', label: '破损照片', type: 'file', required: true, showIf: { key: 'reason', value: '商品破损' } },
    ],
    apis: [
      { name: '查询物流轨迹', result: '包裹已签收，签收人：本人' },
      { name: '重发物流短信', result: '短信已发送至 138****1234' },
    ],
  },
};

const ME = '某负责人';
const ago = minutes => Date.now() - minutes * 60000;
const log = (minutes, type, author, text) => ({ time: ago(minutes), type, author, text });

// 示例数据：type 取值 public 公开回复 / internal 内部备注 / system 状态与字段 / api 接口调用
const cases = [
  {
    id: 'RF-20261216-0042', module: 'RF', title: '订单 ORD-88912 申请退款', state: '自动打款', priority: 'P1',
    owner: ME, creator: '王客服', created: ago(205), apiError: '支付渠道返回超时（已自动重试 3 次）', approvals: ['客服主管', '财务专员'],
    fields: { orderId: 'ORD-88912', level: '金卡', amount: '2600', reason: '商品破损', photo: '破损照片.jpg' },
    logs: [
      log(205, 'system', '系统', '案件已创建'),
      log(204, 'api', '订单接口', '核验通过：原支付金额 2,600 元，支付状态：已支付'),
      log(150, 'public', '王客服', '客户反馈外壳破损，照片已上传。'),
      log(90, 'internal', ME, '@财务专员 金额超过 2000 元，请协助会签。'),
      log(40, 'system', '系统', '会签完成，进入“自动打款”'),
      log(35, 'api', '支付接口', '调用失败：渠道超时，已自动重试 3 次'),
    ],
  },
  {
    id: 'IT-20261226-0007', module: 'IT', title: '新员工高配笔记本申请', state: '待主管审批', priority: 'P2',
    owner: ME, creator: '***', created: ago(120), approvals: [],
    fields: { employee: '***', device: '高配笔记本', office: '上海', date: '2027-01-05', costCenter: '' },
    logs: [log(120, 'system', '系统', '案件已创建')],
  },
  {
    id: 'IT-20261226-0006', module: 'IT', title: '会议室显示器更换', state: '库管备货', priority: 'P3',
    owner: '', creator: ME, created: ago(520), approvals: ['主管'],
    fields: { employee: '***', device: '显示器', office: '北京', date: '2026-12-30', costCenter: 'CC-102' },
    logs: [log(520, 'system', '系统', '案件已创建'), log(400, 'system', '主管', '审批通过，进入“库管备货”')],
  },
  {
    id: 'RF-20261226-0051', module: 'RF', title: '订单 ORD-90315 七天无理由退款', state: '金额分流审批', priority: 'P2',
    owner: '', creator: '***', created: ago(30), approvals: [],
    fields: { orderId: 'ORD-90315', level: '普通', amount: '320', reason: '七天无理由' },
    logs: [log(30, 'system', '系统', '案件已创建'), log(29, 'api', '订单接口', '核验通过：支付状态：已支付')],
  },
];
